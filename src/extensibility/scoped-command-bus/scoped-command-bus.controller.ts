import { Body, Controller, Post } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { boundedInteger } from '../input';
import { CalculateQuote, InspectCommandScope } from './quote.commands';
import { ScopedCommandBus } from './scoped-command-bus.service';

@Controller('extensibility/advanced/commands')
export class ScopedCommandBusController {
  constructor(private readonly bus: ScopedCommandBus) {}

  @Post('quote')
  async quote(
    @Body('quantity') quantity: unknown,
    @Body('unitPriceCents') unitPriceCents: unknown,
  ) {
    const command = new CalculateQuote(
      boundedInteger(quantity, 'quantity', 1, 1000),
      boundedInteger(unitPriceCents, 'unitPriceCents', 1, 10000000),
    );
    const scope = this.bus.openScope({ correlationId: randomUUID() });
    const [quote, audit] = await Promise.all([
      scope.execute(command),
      scope.execute(new InspectCommandScope()),
    ]);
    return { quote, audit };
  }
}
