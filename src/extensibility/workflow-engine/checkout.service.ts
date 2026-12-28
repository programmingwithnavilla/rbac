import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  CHECKOUT_ENGINE,
  type CheckoutContext,
  type CheckoutInput,
} from './checkout.contract';
import { WorkflowEngine } from './workflow-engine';

@Injectable()
export class CheckoutService {
  constructor(
    @Inject(CHECKOUT_ENGINE)
    private readonly workflow: WorkflowEngine<CheckoutContext>,
  ) {}

  plan() {
    return this.workflow.plan();
  }

  async checkout(input: CheckoutInput) {
    const context: CheckoutContext = {
      orderId: randomUUID(),
      input: Object.freeze({ ...input }),
    };
    const result = await this.workflow.run(context);
    if (result.status !== 'completed') return result;
    if (!context.order) throw new Error('Checkout completed without an order');
    return { ...result, order: context.order };
  }
}
