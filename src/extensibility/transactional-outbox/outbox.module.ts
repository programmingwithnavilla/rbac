import { DynamicModule, Module, Type } from '@nestjs/common';
import { MemoryOutboxStore } from './memory-outbox.store';
import {
  OUTBOX_CLOCK,
  OUTBOX_HANDLERS,
  OUTBOX_OPTIONS,
  OUTBOX_STORE,
  OutboxHandler,
  OutboxOptions,
} from './outbox.contract';
import { OutboxController } from './outbox.controller';
import { OrderAudit, SalesProjection } from './outbox.handlers';
import { OutboxDispatcher, OutboxOrdersService } from './outbox.service';

export const DEFAULT_OUTBOX_OPTIONS: OutboxOptions = Object.freeze({
  maxAttempts: 3,
  retryDelayMs: 1000,
  leaseMs: 30000,
  batchSize: 20,
});

@Module({
  controllers: [OutboxController],
  providers: [
    MemoryOutboxStore,
    { provide: OUTBOX_STORE, useExisting: MemoryOutboxStore },
    { provide: OUTBOX_CLOCK, useValue: { now: () => Date.now() } },
    OutboxDispatcher,
    OutboxOrdersService,
  ],
  exports: [OutboxOrdersService, OutboxDispatcher],
})
export class OutboxModule {
  static register(
    extra: Type<OutboxHandler>[] = [],
    options: Partial<OutboxOptions> = {},
  ): DynamicModule {
    const handlers = [SalesProjection, OrderAudit, ...extra];
    return {
      module: OutboxModule,
      providers: [
        ...handlers,
        {
          provide: OUTBOX_OPTIONS,
          useValue: Object.freeze({ ...DEFAULT_OUTBOX_OPTIONS, ...options }),
        },
        {
          provide: OUTBOX_HANDLERS,
          inject: handlers,
          useFactory: (...registered: OutboxHandler[]) => registered,
        },
      ],
    };
  }
}
