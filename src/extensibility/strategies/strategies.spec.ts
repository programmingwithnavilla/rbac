import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ShippingService } from './shipping.service';
import { ShippingStrategy } from './shipping.strategy';
import { StrategiesModule } from './strategies.module';

@Injectable()
class Pickup implements ShippingStrategy {
  readonly name = 'pickup';
  quote() {
    return 0;
  }
}

describe('Strategy registry', () => {
  it('adds pickup without modifying the service', async () => {
    const module = await Test.createTestingModule({
      imports: [StrategiesModule.register([Pickup])],
    }).compile();
    const shipping = module.get(ShippingService);
    expect(shipping.list()).toEqual(['standard', 'express', 'pickup']);
    expect(shipping.quote('pickup', 500).amountCents).toBe(0);
    expect(shipping.quote('standard', 1500).amountCents).toBe(600);
    expect(() => shipping.quote('unknown', 500)).toThrow(
      'Unknown shipping strategy',
    );
    await module.close();
  });

  it('rejects duplicate keys at startup', async () => {
    await expect(
      Test.createTestingModule({
        imports: [StrategiesModule.register([Pickup, Pickup])],
      }).compile(),
    ).rejects.toThrow('Duplicate shipping strategy');
  });
});
