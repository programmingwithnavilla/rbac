import { DynamicModule, Module, Type } from '@nestjs/common';
import { ShippingController } from './shipping.controller';
import { ShippingService } from './shipping.service';
import {
  ExpressShipping,
  SHIPPING_STRATEGIES,
  ShippingStrategy,
  StandardShipping,
} from './shipping.strategy';

@Module({
  controllers: [ShippingController],
  providers: [ShippingService],
  exports: [ShippingService],
})
export class StrategiesModule {
  static register(extra: Type<ShippingStrategy>[] = []): DynamicModule {
    const strategies = [StandardShipping, ExpressShipping, ...extra];
    return {
      module: StrategiesModule,
      providers: [
        ...strategies,
        // Nest doesn't have native multi-binding: assemble the array explicitly.
        {
          provide: SHIPPING_STRATEGIES,
          inject: strategies,
          useFactory: (...items: ShippingStrategy[]) => items,
        },
      ],
    };
  }
}
