import { Injectable } from '@nestjs/common';
import { OrderPlacedEvent, OutboxHandler } from './outbox.contract';

@Injectable()
export class SalesProjection implements OutboxHandler {
  readonly name = 'sales-projection';
  private readonly processed = new Set<string>();
  private totalCents = 0;

  handle(event: OrderPlacedEvent) {
    // At-least-once delivery means a handler MUST be idempotent.
    if (this.processed.has(event.id)) return;
    this.totalCents += event.payload.amountCents;
    this.processed.add(event.id);
  }

  total() {
    return this.totalCents;
  }
}

@Injectable()
export class OrderAudit implements OutboxHandler {
  readonly name = 'order-audit';
  private readonly entries = new Map<string, OrderPlacedEvent>();
  handle(event: OrderPlacedEvent) {
    this.entries.set(event.id, event);
  }
  count() {
    return this.entries.size;
  }
}
