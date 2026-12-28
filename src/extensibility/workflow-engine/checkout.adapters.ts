import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  CheckoutOrder,
  DemoPayment,
  InventoryPort,
  OrderStore,
  PaymentPort,
  PaymentReceipt,
  Reservation,
} from './checkout.contract';
import { StepRejected } from './workflow.contract';

@Injectable()
export class MemoryInventory implements InventoryPort {
  private readonly products = new Map([
    ['book', { available: 10, unitPriceCents: 1500 }],
    ['keyboard', { available: 5, unitPriceCents: 8000 }],
  ]);
  private readonly reservations = new Map<string, Reservation>();

  reserve(sku: string, quantity: number): Reservation {
    const product = this.products.get(sku);
    if (!product) throw new StepRejected('PRODUCT_NOT_FOUND');
    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      product.available < quantity
    ) {
      throw new StepRejected('INSUFFICIENT_STOCK');
    }
    product.available -= quantity;
    const reservation = Object.freeze({
      id: randomUUID(),
      sku,
      quantity,
      unitPriceCents: product.unitPriceCents,
    });
    this.reservations.set(reservation.id, reservation);
    return reservation;
  }

  release(id: string) {
    const reservation = this.reservations.get(id);
    if (!reservation) return; // idempotent compensation
    const product = this.products.get(reservation.sku);
    if (!product) throw new Error('Reserved product no longer exists');
    product.available += reservation.quantity;
    this.reservations.delete(id);
  }

  available(sku: string) {
    return this.products.get(sku)?.available;
  }
}

@Injectable()
export class DemoPayments implements PaymentPort {
  private readonly paid = new Map<string, PaymentReceipt>();

  charge(amountCents: number, payment: DemoPayment) {
    if (payment === 'declined') throw new StepRejected('PAYMENT_DECLINED');
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0)
      throw new StepRejected('INVALID_CHARGE');
    const receipt = Object.freeze({ id: randomUUID(), amountCents });
    this.paid.set(receipt.id, receipt);
    return receipt;
  }

  refund(id: string) {
    this.paid.delete(id);
  }

  capturedCount() {
    return this.paid.size;
  }
}

@Injectable()
export class MemoryCheckoutOrders implements OrderStore {
  private readonly orders = new Map<string, CheckoutOrder>();

  save(order: CheckoutOrder) {
    if (this.orders.has(order.id))
      throw new StepRejected('ORDER_ALREADY_EXISTS');
    this.orders.set(order.id, Object.freeze({ ...order }));
  }

  remove(id: string) {
    this.orders.delete(id);
  }

  count() {
    return this.orders.size;
  }
}
