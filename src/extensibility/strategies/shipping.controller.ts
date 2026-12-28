import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { boundedInteger } from '../input';
import { ShippingService } from './shipping.service';

@Controller('extensibility/strategies')
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get()
  list() {
    return this.shipping.list();
  }

  @Get(':name')
  quote(
    @Param('name') name: string,
    @Query('weight', ParseIntPipe) weightGrams: number,
  ) {
    return this.shipping.quote(
      name,
      boundedInteger(weightGrams, 'weight', 1, 100000),
    );
  }
}
