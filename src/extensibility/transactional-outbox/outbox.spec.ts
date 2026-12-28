import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MemoryOutboxStore } from './memory-outbox.store';
import {
  IdempotencyConflict,
  OrderPlacedEvent,
  OUTBOX_CLOCK,
  OUTBOX_STORE,
  OutboxStore,
  OutboxHandler,
} from './outbox.contract';
import { OrderAudit, SalesProjection } from './outbox.handlers';
import { DEFAULT_OUTBOX_OPTIONS, OutboxModule } from './outbox.module';
import { OutboxDispatcher, OutboxOrdersService } from './outbox.service';

@Injectable()
class FlakyReceipt implements OutboxHandler {
  readonly name = 'receipt';
  readonly received = new Set<string>();
  calls = 0;
  handle(event: OrderPlacedEvent) {
    this.calls++;
    if (this.received.has(event.id)) return;
    this.received.add(event.id);
    // Side effect happened, but acknowledgement was lost.
    throw new Error('Acknowledgement lost');
  }
}

@Injectable()
class OfflineSubscriber implements OutboxHandler {
  readonly name = 'offline';
  handle() {
    throw new Error('offline');
  }
}

describe('Transactional outbox', () => {
  it('atomically places an order + event, and deduplicates equal requests', async () => {
    const app = await Test.createTestingModule({
      imports: [OutboxModule.register()],
    }).compile();
    try {
      const orders = app.get(OutboxOrdersService);
      const first = await orders.place('request-1', 1000);
      expect(first.replayed).toBe(false);
      expect(await orders.findOrder(first.order.id)).toEqual(first.order);
      expect(await orders.place('request-1', 1000)).toEqual({
        ...first,
        replayed: true,
      });
      await expect(orders.place('request-1', 999)).rejects.toThrow(
        IdempotencyConflict,
      );
      expect((await orders.inspect(first.eventId)).event.payload).toEqual(
        first.order,
      );
      expect(
        (await orders.inspect(first.eventId)).deliveries.map(
          (row) => row.status,
        ),
      ).toEqual(['pending', 'pending']);
    } finally {
      await app.close();
    }
  });

  it('leases once across concurrent workers and retries only the failed handler after backoff', async () => {
    let now = 1000;
    const app = await Test.createTestingModule({
      imports: [OutboxModule.register([FlakyReceipt])],
    })
      .overrideProvider(OUTBOX_CLOCK)
      .useValue({ now: () => now })
      .compile();
    try {
      const orders = app.get(OutboxOrdersService);
      const worker = app.get(OutboxDispatcher);
      const placed = await orders.place('request-2', 1500);
      const outputs = await Promise.all([worker.drain(), worker.drain()]);
      expect(outputs.flat()).toHaveLength(3);
      expect(app.get(SalesProjection).total()).toBe(1500);
      expect(app.get(OrderAudit).count()).toBe(1);
      expect(app.get(FlakyReceipt).calls).toBe(1);
      expect(await worker.drain()).toEqual([]);
      now += 1000;
      expect(await worker.drain()).toEqual([
        {
          eventId: placed.eventId,
          handler: 'receipt',
          attempt: 2,
          status: 'delivered',
        },
      ]);
      expect(app.get(FlakyReceipt).calls).toBe(2);
      expect(app.get(FlakyReceipt).received.size).toBe(1);
      expect(app.get(SalesProjection).total()).toBe(1500);
      expect(
        (await orders.inspect(placed.eventId)).deliveries.every(
          (row) => row.status === 'delivered',
        ),
      ).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('marks a failing receiver dead after its attempt budget', async () => {
    let now = 0;
    const app = await Test.createTestingModule({
      imports: [OutboxModule.register([OfflineSubscriber], { maxAttempts: 2 })],
    })
      .overrideProvider(OUTBOX_CLOCK)
      .useValue({ now: () => now })
      .compile();
    try {
      const placed = await app
        .get(OutboxOrdersService)
        .place('request-3', 2000);
      const worker = app.get(OutboxDispatcher);
      await worker.drain();
      now = 1000;
      expect(await worker.drain()).toEqual([
        {
          eventId: placed.eventId,
          handler: 'offline',
          attempt: 2,
          status: 'dead',
        },
      ]);
      now += 100000;
      expect(await worker.drain()).toEqual([]);
      expect(
        (await app.get(OutboxOrdersService).inspect(placed.eventId)).deliveries,
      ).toContainEqual({
        handler: 'offline',
        status: 'dead',
        attempts: 2,
        lastError: 'HANDLER_FAILED',
      });
    } finally {
      await app.close();
    }
  });

  it('fences expired leases so a late worker cannot overwrite the renewed delivery', () => {
    const store = new MemoryOutboxStore();
    const options = { ...DEFAULT_OUTBOX_OPTIONS, leaseMs: 10 };
    store.place('request-4', 100, ['worker'], 0);
    const [first] = store.claim(0, options);
    expect(store.claim(5, options)).toEqual([]);
    const [second] = store.claim(10, options);
    expect(first.token).not.toBe(second.token);
    expect(second.attempt).toBe(2);
    expect(store.settle(first, false, 11, options)).toBe('stale');
    expect(store.settle(second, true, 11, options)).toBe('delivered');
    expect(store.inspect(second.event.id)?.deliveries).toEqual([
      { handler: 'worker', status: 'delivered', attempts: 2 },
    ]);
  });

  it('accepts an asynchronous persistence adapter through the same port', async () => {
    const store = new MemoryOutboxStore();
    const adapter: OutboxStore = {
      place: (...args) => Promise.resolve(store.place(...args)),
      claim: (...args) => Promise.resolve(store.claim(...args)),
      settle: (...args) => Promise.resolve(store.settle(...args)),
      findOrder: (...args) => Promise.resolve(store.findOrder(...args)),
      inspect: (...args) => Promise.resolve(store.inspect(...args)),
    };
    const app = await Test.createTestingModule({
      imports: [OutboxModule.register()],
    })
      .overrideProvider(OUTBOX_STORE)
      .useValue(adapter)
      .compile();
    try {
      const orders = app.get(OutboxOrdersService);
      const placed = await orders.place('async-adapter', 100);
      expect(await app.get(OutboxDispatcher).drain()).toHaveLength(2);
      expect(
        (await orders.inspect(placed.eventId)).deliveries.every(
          (delivery) => delivery.status === 'delivered',
        ),
      ).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('marks an expired final-attempt lease dead instead of re-claiming forever', () => {
    const store = new MemoryOutboxStore();
    const options = { ...DEFAULT_OUTBOX_OPTIONS, leaseMs: 10, maxAttempts: 1 };
    const placed = store.place('expired', 100, ['worker'], 0);
    store.claim(0, options);
    expect(store.claim(10, options)).toEqual([]);
    expect(store.inspect(placed.eventId)?.deliveries).toEqual([
      {
        handler: 'worker',
        status: 'dead',
        attempts: 1,
        lastError: 'LEASE_EXPIRED',
      },
    ]);
  });
});
