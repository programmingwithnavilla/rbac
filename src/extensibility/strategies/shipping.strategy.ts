import { Injectable } from '@nestjs/common';

export const SHIPPING_STRATEGIES = Symbol('SHIPPING_STRATEGIES');

export interface ShippingStrategy {
  readonly name: string;
  quote(weightGrams: number): number;
}

@Injectable()
export class StandardShipping implements ShippingStrategy {
  readonly name = 'standard';
  quote(weightGrams: number) {
    return 400 + Math.ceil(weightGrams / 1000) * 100;
  }
}

@Injectable()
export class ExpressShipping implements ShippingStrategy {
  readonly name = 'express';
  quote(weightGrams: number) {
    return 900 + Math.ceil(weightGrams / 1000) * 200;
  }
}
