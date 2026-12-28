import { DynamicModule, Module, Type } from '@nestjs/common';
import { EventsController } from './events.controller';
import {
  AuditSubscriber,
  MetricsSubscriber,
  ORDER_SUBSCRIBERS,
  OrderSubscriber,
} from './order.event';
import { OrderEventBus, OrdersService } from './order-events.service';

@Module({
  controllers: [EventsController],
  providers: [OrderEventBus, OrdersService],
  exports: [OrdersService],
})
export class EventsModule {
  static register(extra: Type<OrderSubscriber>[] = []): DynamicModule {
    const subscribers = [AuditSubscriber, MetricsSubscriber, ...extra];
    return {
      module: EventsModule,
      providers: [
        ...subscribers,
        {
          provide: ORDER_SUBSCRIBERS,
          inject: subscribers,
          useFactory: (...items: OrderSubscriber[]) => items,
        },
      ],
    };
  }
}
