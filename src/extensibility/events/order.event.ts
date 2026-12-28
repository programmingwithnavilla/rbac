import { Injectable } from '@nestjs/common';

export const ORDER_SUBSCRIBERS = Symbol('ORDER_SUBSCRIBERS');

export interface OrderPlaced {
  readonly id: string;
  readonly amountCents: number;
}

export interface OrderSubscriber {
  readonly name: string;
  handle(event: OrderPlaced): void | Promise<void>;
}

@Injectable()
export class AuditSubscriber implements OrderSubscriber {
  readonly name = 'audit';
  readonly entries: OrderPlaced[] = [];
  handle(event: OrderPlaced) {
    this.entries.push(event);
  }
}

@Injectable()
export class MetricsSubscriber implements OrderSubscriber {
  readonly name = 'metrics';
  count = 0;
  handle() {
    this.count++;
  }
}
