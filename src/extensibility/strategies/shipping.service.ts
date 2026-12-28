import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { SHIPPING_STRATEGIES, ShippingStrategy } from './shipping.strategy';

@Injectable()
export class ShippingService {
  private readonly strategies = new Map<string, ShippingStrategy>();

  constructor(
    @Inject(SHIPPING_STRATEGIES) strategies: readonly ShippingStrategy[],
  ) {
    for (const strategy of strategies) {
      if (this.strategies.has(strategy.name)) {
        throw new Error(`Duplicate shipping strategy: ${strategy.name}`);
      }
      this.strategies.set(strategy.name, strategy);
    }
  }

  list() {
    return [...this.strategies.keys()];
  }

  quote(name: string, weightGrams: number) {
    const strategy = this.strategies.get(name);
    if (!strategy)
      throw new BadRequestException(`Unknown shipping strategy: ${name}`);
    return {
      strategy: name,
      weightGrams,
      amountCents: strategy.quote(weightGrams),
    };
  }
}
