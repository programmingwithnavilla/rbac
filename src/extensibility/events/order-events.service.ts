import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ORDER_SUBSCRIBERS, OrderPlaced, OrderSubscriber } from './order.event';

@Injectable()
export class OrderEventBus {
  constructor(
    @Inject(ORDER_SUBSCRIBERS)
    private readonly subscribers: readonly OrderSubscriber[],
  ) {
    if (
      new Set(subscribers.map((subscriber) => subscriber.name)).size !==
      subscribers.length
    ) {
      throw new Error('Duplicate order subscriber name');
    }
  }

  async publish(event: OrderPlaced) {
    // All handlers are attempted; a failed side effect must not hide other outcomes.
    const results = await Promise.allSettled(
      this.subscribers.map((subscriber) =>
        Promise.resolve().then(() => subscriber.handle(event)),
      ),
    );
    return results.map((result, index) => ({
      subscriber: this.subscribers[index].name,
      status: result.status === 'fulfilled' ? 'handled' : 'failed',
    }));
  }
}

@Injectable()
export class OrdersService {
  constructor(private readonly events: OrderEventBus) {}

  async place(amountCents: number) {
    const order: OrderPlaced = Object.freeze({ id: randomUUID(), amountCents });
    return { order, deliveries: await this.events.publish(order) };
  }
}
