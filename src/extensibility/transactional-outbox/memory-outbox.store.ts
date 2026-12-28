import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  DeliveryClaim,
  DeliverySnapshot,
  IdempotencyConflict,
  OrderPlacedEvent,
  OutboxOrder,
  OutboxOptions,
  OutboxStore,
  Placement,
} from './outbox.contract';

interface DeliveryRow extends DeliverySnapshot {
  claimToken?: string;
  leaseUntil?: number;
}

interface Commit {
  order: OutboxOrder;
  event: OrderPlacedEvent;
  deliveries: DeliveryRow[];
}

/**
 * Single-process transaction simulator. Both order and outbox event become
 * visible in one synchronous Map mutation; it is NOT durable storage.
 */
@Injectable()
export class MemoryOutboxStore implements OutboxStore {
  private readonly commits = new Map<string, Commit>();

  place(
    key: string,
    amountCents: number,
    handlers: readonly string[],
    now: number,
  ): Placement {
    const existing = this.commits.get(key);
    if (existing) {
      if (existing.order.amountCents !== amountCents)
        throw new IdempotencyConflict();
      return {
        order: existing.order,
        eventId: existing.event.id,
        replayed: true,
      };
    }

    const order = Object.freeze({ id: randomUUID(), amountCents });
    const event: OrderPlacedEvent = Object.freeze({
      id: randomUUID(),
      type: 'order.placed',
      occurredAt: now,
      payload: Object.freeze({ ...order }),
    });
    this.commits.set(key, {
      order,
      event,
      deliveries: handlers.map((handler) => ({
        handler,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: now,
      })),
    });
    return { order, eventId: event.id, replayed: false };
  }

  claim(now: number, options: OutboxOptions): DeliveryClaim[] {
    const claims: DeliveryClaim[] = [];

    for (const commit of this.commits.values()) {
      for (const row of commit.deliveries) {
        const due =
          (row.status === 'pending' &&
            (row.nextAttemptAt ?? Infinity) <= now) ||
          (row.status === 'in-flight' && (row.leaseUntil ?? Infinity) <= now);
        if (!due) continue;

        if (row.attempts >= options.maxAttempts) {
          this.clearLease(row);
          row.status = 'dead';
          row.lastError = 'LEASE_EXPIRED';
          delete row.nextAttemptAt;
          continue;
        }

        row.status = 'in-flight';
        row.attempts++;
        row.claimToken = randomUUID();
        row.leaseUntil = now + options.leaseMs;
        delete row.nextAttemptAt;

        claims.push({
          event: commit.event,
          handler: row.handler,
          token: row.claimToken,
          attempt: row.attempts,
        });
        if (claims.length === options.batchSize) return claims;
      }
    }
    return claims;
  }

  settle(
    claim: DeliveryClaim,
    success: boolean,
    now: number,
    options: OutboxOptions,
  ) {
    const row = this.find(claim.event.id)?.deliveries.find(
      (delivery) => delivery.handler === claim.handler,
    );
    // Fencing token: a late worker cannot overwrite a renewed lease.
    if (
      !row ||
      row.status !== 'in-flight' ||
      row.claimToken !== claim.token ||
      (row.leaseUntil ?? 0) <= now
    ) {
      return 'stale';
    }
    this.clearLease(row);
    if (success) {
      row.status = 'delivered';
      delete row.lastError;
    } else {
      row.lastError = 'HANDLER_FAILED'; // keep private exception details out of status endpoints
      row.status = row.attempts >= options.maxAttempts ? 'dead' : 'pending';
      if (row.status === 'pending') {
        row.nextAttemptAt =
          now + options.retryDelayMs * 2 ** (row.attempts - 1);
      }
    }
    return row.status;
  }

  findOrder(id: string) {
    for (const commit of this.commits.values()) {
      if (commit.order.id === id) return commit.order;
    }
    return undefined;
  }

  inspect(eventId: string) {
    const commit = this.find(eventId);
    if (!commit) return undefined;
    return {
      event: commit.event,
      deliveries: commit.deliveries.map(
        ({ handler, status, attempts, nextAttemptAt, lastError }) => ({
          handler,
          status,
          attempts,
          ...(nextAttemptAt === undefined ? {} : { nextAttemptAt }),
          ...(lastError === undefined ? {} : { lastError }),
        }),
      ),
    };
  }

  private find(eventId: string) {
    for (const commit of this.commits.values()) {
      if (commit.event.id === eventId) return commit;
    }
    return undefined;
  }

  private clearLease(row: DeliveryRow) {
    delete row.claimToken;
    delete row.leaseUntil;
  }
}
