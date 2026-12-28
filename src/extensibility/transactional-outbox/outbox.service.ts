import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  OUTBOX_CLOCK,
  OUTBOX_HANDLERS,
  OUTBOX_OPTIONS,
  OUTBOX_STORE,
  type OutboxClock,
  type OutboxHandler,
  type OutboxOptions,
  type OutboxStore,
} from './outbox.contract';

@Injectable()
export class OutboxDispatcher {
  private readonly handlers = new Map<string, OutboxHandler>();

  constructor(
    @Inject(OUTBOX_HANDLERS) handlers: readonly OutboxHandler[],
    @Inject(OUTBOX_STORE) private readonly store: OutboxStore,
    @Inject(OUTBOX_CLOCK) private readonly clock: OutboxClock,
    @Inject(OUTBOX_OPTIONS) private readonly options: OutboxOptions,
  ) {
    for (const handler of handlers) {
      if (!handler.name || this.handlers.has(handler.name))
        throw new Error(`Invalid or duplicate outbox handler: ${handler.name}`);
      this.handlers.set(handler.name, handler);
    }
    if (
      !Number.isSafeInteger(options.maxAttempts) ||
      options.maxAttempts < 1 ||
      options.maxAttempts > 10 ||
      !Number.isSafeInteger(options.retryDelayMs) ||
      options.retryDelayMs < 1 ||
      options.retryDelayMs > 60000 ||
      !Number.isSafeInteger(options.leaseMs) ||
      options.leaseMs < 1 ||
      options.leaseMs > 600000 ||
      !Number.isSafeInteger(options.batchSize) ||
      options.batchSize < 1 ||
      options.batchSize > 100
    ) {
      throw new Error('Invalid outbox options');
    }
  }

  recipients() {
    return [...this.handlers.keys()];
  }

  async drain() {
    // Atomic leasing belongs to the store; concurrent workers claim distinct rows.
    const claims = await this.store.claim(this.clock.now(), this.options);
    return Promise.all(
      claims.map(async (claim) => {
        let success = false;
        const handler = this.handlers.get(claim.handler);
        try {
          if (!handler) throw new Error('Missing handler');
          await handler.handle(claim.event);
          success = true;
        } catch {
          // The store handles backoff and terminal failure per recipient.
        }
        const status = await this.store.settle(
          claim,
          success,
          this.clock.now(),
          this.options,
        );
        return {
          eventId: claim.event.id,
          handler: claim.handler,
          attempt: claim.attempt,
          status,
        };
      }),
    );
  }
}

@Injectable()
export class OutboxOrdersService {
  constructor(
    @Inject(OUTBOX_STORE) private readonly store: OutboxStore,
    @Inject(OUTBOX_CLOCK) private readonly clock: OutboxClock,
    private readonly dispatcher: OutboxDispatcher,
  ) {}

  async place(key: string, amountCents: number) {
    return this.store.place(
      key,
      amountCents,
      this.dispatcher.recipients(),
      this.clock.now(),
    );
  }

  async findOrder(id: string) {
    const order = await this.store.findOrder(id);
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async inspect(eventId: string) {
    const status = await this.store.inspect(eventId);
    if (!status) throw new NotFoundException('Event not found');
    return status;
  }
}
