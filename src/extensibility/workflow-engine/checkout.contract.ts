export const INVENTORY = Symbol('CHECKOUT_INVENTORY');
export const PAYMENT = Symbol('CHECKOUT_PAYMENT');
export const ORDER_STORE = Symbol('CHECKOUT_ORDER_STORE');
export const CHECKOUT_ENGINE = Symbol('CHECKOUT_ENGINE');

export type DemoPayment = 'approved' | 'declined';
export interface CheckoutInput {
  readonly sku: string;
  readonly quantity: number;
  readonly payment: DemoPayment;
}

export interface Reservation {
  readonly id: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitPriceCents: number;
}

export interface PaymentReceipt {
  readonly id: string;
  readonly amountCents: number;
}

export interface CheckoutOrder {
  readonly id: string;
  readonly sku: string;
  readonly quantity: number;
  readonly totalCents: number;
  readonly paymentId: string;
}

export interface CheckoutContext {
  readonly orderId: string;
  readonly input: CheckoutInput;
  reservation?: Reservation;
  paymentReceipt?: PaymentReceipt;
  order?: CheckoutOrder;
}

export interface InventoryPort {
  reserve(sku: string, quantity: number): Reservation | Promise<Reservation>;
  release(reservationId: string): void | Promise<void>;
}

export interface PaymentPort {
  charge(
    amountCents: number,
    payment: DemoPayment,
  ): PaymentReceipt | Promise<PaymentReceipt>;
  refund(paymentId: string): void | Promise<void>;
}

export interface OrderStore {
  save(order: CheckoutOrder): void | Promise<void>;
  remove(orderId: string): void | Promise<void>;
}
