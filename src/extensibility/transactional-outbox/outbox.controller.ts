import {
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Param,
  Post,
} from '@nestjs/common';
import { boundedInteger, requiredText } from '../input';
import { IdempotencyConflict } from './outbox.contract';
import { OutboxDispatcher, OutboxOrdersService } from './outbox.service';

@Controller('extensibility/advanced/outbox')
export class OutboxController {
  constructor(
    private readonly orders: OutboxOrdersService,
    private readonly dispatcher: OutboxDispatcher,
  ) {}

  @Post('orders')
  async place(
    @Headers('idempotency-key') key: unknown,
    @Body('amountCents') amount: unknown,
  ) {
    try {
      return await this.orders.place(
        requiredText(key, 'Idempotency-Key', 100),
        boundedInteger(amount, 'amountCents', 1, 100000000),
      );
    } catch (error) {
      if (error instanceof IdempotencyConflict)
        throw new ConflictException(error.message);
      throw error;
    }
  }

  @Post('drain')
  drain() {
    return this.dispatcher.drain();
  }

  @Get('orders/:id')
  findOrder(@Param('id') id: string) {
    return this.orders.findOrder(id);
  }

  @Get('events/:id')
  inspect(@Param('id') id: string) {
    return this.orders.inspect(id);
  }
}
