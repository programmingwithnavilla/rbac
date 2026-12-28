import { Body, Controller, Post } from '@nestjs/common';
import { boundedInteger } from '../input';
import { OrdersService } from './order-events.service';

@Controller('extensibility/events')
export class EventsController {
  constructor(private readonly orders: OrdersService) {}

  @Post('orders')
  place(@Body('amountCents') amount: unknown) {
    return this.orders.place(
      boundedInteger(amount, 'amountCents', 1, 100000000),
    );
  }
}
