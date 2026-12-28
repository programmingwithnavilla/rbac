export const OUTBOX_STORE = Symbol('OUTBOX_STORE');
export const OUTBOX_HANDLERS = Symbol('OUTBOX_HANDLERS');
export const OUTBOX_CLOCK = Symbol('OUTBOX_CLOCK');
export const OUTBOX_OPTIONS = Symbol('OUTBOX_OPTIONS');

export interface OutboxOrder {
  readonly id: string;
  readonly amountCents: number;
}

export interface OrderPlacedEvent {
  readonly id: string;
  readonly type: 'order.placed';
  readonly occurredAt: number;
  readonly payload: OutboxOrder;
}

export interface OutboxHandler {
  readonly name: string;
  handle(event: OrderPlacedEvent): void | Promise<void>;
}

export interface OutboxClock {
  now(): number;
}

export interface OutboxOptions {
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  readonly leaseMs: number;
  readonly batchSize: number;
}

export type DeliveryStatus = 'pending' | 'in-flight' | 'delivered' | 'dead';

export interface DeliveryClaim {
  readonly event: OrderPlacedEvent;
  readonly handler: string;
  readonly token: string;
  readonly attempt: number;
}

export interface DeliverySnapshot {
  handler: string;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt?: number;
  lastError?: string;
}

export interface Placement {
  order: OutboxOrder;
  eventId: string;
  replayed: boolean;
}

export class IdempotencyConflict extends Error {
  constructor() {
    super('Idempotency key already used with a different payload');
  }
}

export interface EventStatus {
  event: OrderPlacedEvent;
  deliveries: DeliverySnapshot[];
}

/**
 * A DB adapter implements atomic placement, lease acquisition, and fenced settlement.
 * Accept async implementations instead of coupling the port to in-memory storage.
 */
export interface OutboxStore {
  place(
    key: string,
    amountCents: number,
    handlers: readonly string[],
    now: number,
  ): Placement | Promise<Placement>;
  claim(
    now: number,
    options: OutboxOptions,
  ): DeliveryClaim[] | Promise<DeliveryClaim[]>;
  settle(
    claim: DeliveryClaim,
    success: boolean,
    now: number,
    options: OutboxOptions,
  ): DeliveryStatus | 'stale' | Promise<DeliveryStatus | 'stale'>;
  findOrder(
    id: string,
  ): OutboxOrder | undefined | Promise<OutboxOrder | undefined>;
  inspect(
    eventId: string,
  ): EventStatus | undefined | Promise<EventStatus | undefined>;
}
