import { Module } from '@nestjs/common';
import { ConsoleTransport, MemoryTransport } from './notification.adapters';
import { NotificationController } from './notification.controller';
import {
  NOTIFICATION_OPTIONS,
  NOTIFICATION_TRANSPORT,
  NotificationOptions,
  NotificationTransport,
} from './notification.port';
import { NotificationService } from './notification.service';

export const DEFAULT_TRANSPORT = Symbol('DEFAULT_TRANSPORT');

@Module({
  controllers: [NotificationController],
  providers: [
    ConsoleTransport,
    // useValue: runtime configuration.
    {
      provide: NOTIFICATION_OPTIONS,
      useValue: { sender: 'extensibility-lab' } satisfies NotificationOptions,
    },
    // useClass: bind an abstraction to a concrete adapter.
    { provide: DEFAULT_TRANSPORT, useClass: MemoryTransport },
    // useFactory: select at composition time; the consumer stays unchanged.
    {
      provide: NOTIFICATION_TRANSPORT,
      inject: [DEFAULT_TRANSPORT, ConsoleTransport],
      useFactory: (
        memory: NotificationTransport,
        consolePreview: ConsoleTransport,
      ): NotificationTransport =>
        process.env.DEMO_NOTIFICATION_TRANSPORT === 'console'
          ? consolePreview
          : memory,
    },
    // useExisting: alias the same instance, not a second instance.
    { provide: MemoryTransport, useExisting: DEFAULT_TRANSPORT },
    NotificationService,
  ],
  exports: [NotificationService, NOTIFICATION_TRANSPORT],
})
export class CustomProvidersModule {}
