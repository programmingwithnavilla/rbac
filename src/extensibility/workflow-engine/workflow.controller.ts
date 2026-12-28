import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { boundedInteger, requiredText } from '../input';
import { CheckoutService } from './checkout.service';

@Controller('extensibility/advanced/workflow')
export class WorkflowController {
  constructor(private readonly checkout: CheckoutService) {}

  @Get('plan')
  plan() {
    return { steps: this.checkout.plan() };
  }

  @Post('checkouts')
  async execute(
    @Body('sku') sku: unknown,
    @Body('quantity') qty: unknown,
    @Body('payment') payment: unknown,
  ) {
    if (payment !== 'approved' && payment !== 'declined') {
      throw new BadRequestException(
        'payment must be approved or declined (simulation)',
      );
    }
    const result = await this.checkout.checkout({
      sku: requiredText(sku, 'sku', 80),
      quantity: boundedInteger(qty, 'quantity', 1, 10),
      payment,
    });
    if (result.status === 'compensation-failed')
      throw new ServiceUnavailableException(result);
    if (result.status === 'rolled-back') throw new ConflictException(result);
    return result;
  }
}
