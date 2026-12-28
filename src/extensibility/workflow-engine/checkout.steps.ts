import { Inject, Injectable } from '@nestjs/common';
import {
  INVENTORY,
  ORDER_STORE,
  PAYMENT,
  type CheckoutContext,
  type InventoryPort,
  type OrderStore,
  type PaymentPort,
} from './checkout.contract';
import { WorkflowStep } from './workflow.contract';

@Injectable()
export class ReserveStock implements WorkflowStep<CheckoutContext> {
  readonly name = 'reserve-stock';
  readonly dependsOn = [];

  constructor(@Inject(INVENTORY) private readonly inventory: InventoryPort) {}

  async execute(context: CheckoutContext) {
    const reservation = await this.inventory.reserve(
      context.input.sku,
      context.input.quantity,
    );
    context.reservation = reservation;
    return () => this.inventory.release(reservation.id);
  }
}

@Injectable()
export class ChargePayment implements WorkflowStep<CheckoutContext> {
  readonly name = 'charge-payment';
  readonly dependsOn = ['reserve-stock'];

  constructor(@Inject(PAYMENT) private readonly payments: PaymentPort) {}

  async execute(context: CheckoutContext) {
    if (!context.reservation) throw new Error('Missing reservation');
    const receipt = await this.payments.charge(
      context.reservation.unitPriceCents * context.reservation.quantity,
      context.input.payment,
    );
    context.paymentReceipt = receipt;
    return () => this.payments.refund(receipt.id);
  }
}

@Injectable()
export class SaveOrder implements WorkflowStep<CheckoutContext> {
  readonly name = 'save-order';
  readonly dependsOn = ['charge-payment'];

  constructor(@Inject(ORDER_STORE) private readonly orders: OrderStore) {}

  async execute(context: CheckoutContext) {
    if (!context.reservation || !context.paymentReceipt)
      throw new Error('Checkout is incomplete');
    const order = Object.freeze({
      id: context.orderId,
      sku: context.reservation.sku,
      quantity: context.reservation.quantity,
      totalCents: context.paymentReceipt.amountCents,
      paymentId: context.paymentReceipt.id,
    });
    await this.orders.save(order);
    context.order = order;
    return () => this.orders.remove(order.id);
  }
}
