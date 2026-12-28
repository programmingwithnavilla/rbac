import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventsModule } from './events.module';
import {
  AuditSubscriber,
  MetricsSubscriber,
  OrderPlaced,
  OrderSubscriber,
} from './order.event';
import { OrdersService } from './order-events.service';

@Injectable()
class FailingSubscriber implements OrderSubscriber {
  readonly name = 'failing';
  handle() {
    throw new Error('Subscriber unavailable');
  }
}

@Injectable()
class ReceiptSubscriber implements OrderSubscriber {
  readonly name = 'receipt';
  readonly events: OrderPlaced[] = [];
  handle(event: OrderPlaced) {
    return Promise.resolve().then(() => {
      this.events.push(event);
    });
  }
}

describe('Event subscribers', () => {
  it('adds subscribers without changing the order service and isolates failures', async () => {
    const module = await Test.createTestingModule({
      imports: [EventsModule.register([FailingSubscriber, ReceiptSubscriber])],
    }).compile();
    const result = await module.get(OrdersService).place(1500);
    expect(result.deliveries).toEqual([
      { subscriber: 'audit', status: 'handled' },
      { subscriber: 'metrics', status: 'handled' },
      { subscriber: 'failing', status: 'failed' },
      { subscriber: 'receipt', status: 'handled' },
    ]);
    expect(module.get(AuditSubscriber).entries).toEqual([result.order]);
    expect(module.get(ReceiptSubscriber).events).toEqual([result.order]);
    expect(module.get(MetricsSubscriber).count).toBe(1);
    await module.close();
  });
});
