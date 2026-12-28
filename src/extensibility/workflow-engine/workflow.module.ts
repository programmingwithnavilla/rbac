import { DynamicModule, Module, Type } from '@nestjs/common';
import {
  DemoPayments,
  MemoryCheckoutOrders,
  MemoryInventory,
} from './checkout.adapters';
import {
  CHECKOUT_ENGINE,
  CheckoutContext,
  INVENTORY,
  ORDER_STORE,
  PAYMENT,
} from './checkout.contract';
import { CheckoutService } from './checkout.service';
import { ChargePayment, ReserveStock, SaveOrder } from './checkout.steps';
import { WorkflowController } from './workflow.controller';
import { WorkflowEngine } from './workflow-engine';
import { WorkflowStep } from './workflow.contract';

@Module({
  controllers: [WorkflowController],
  providers: [
    CheckoutService,
    MemoryInventory,
    DemoPayments,
    MemoryCheckoutOrders,
    { provide: INVENTORY, useExisting: MemoryInventory },
    { provide: PAYMENT, useExisting: DemoPayments },
    { provide: ORDER_STORE, useExisting: MemoryCheckoutOrders },
  ],
  exports: [CheckoutService],
})
export class WorkflowModule {
  static register(
    extra: Type<WorkflowStep<CheckoutContext>>[] = [],
  ): DynamicModule {
    // Registration order deliberately differs from dependency order.
    const steps = [SaveOrder, ...extra, ChargePayment, ReserveStock];
    return {
      module: WorkflowModule,
      providers: [
        ...steps,
        {
          provide: CHECKOUT_ENGINE,
          inject: steps,
          useFactory: (...registered: WorkflowStep<CheckoutContext>[]) =>
            new WorkflowEngine(registered),
        },
      ],
    };
  }
}
