import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Command, CommandHandler, Handles } from './command.contract';
import { CalculateQuote, InspectCommandScope } from './quote.commands';
import { CommandAuditContext } from './quote.handlers';
import {
  ScopedCommandBus,
  UnknownCommandError,
} from './scoped-command-bus.service';
import {
  CommandContextModule,
  ScopedCommandBusModule,
} from './scoped-command-bus.module';

class DiscountCommand extends Command<{
  discountCents: number;
  scopeId: string;
}> {
  constructor(readonly totalCents: number) {
    super();
  }
}

@Injectable()
@Handles(DiscountCommand)
class DiscountHandler implements CommandHandler<DiscountCommand> {
  constructor(private readonly audit: CommandAuditContext) {}

  async execute(command: DiscountCommand) {
    await Promise.resolve();
    return {
      discountCents: Math.floor(command.totalCents / 10),
      scopeId: this.audit.scopeId,
    };
  }
}

@Module({ imports: [CommandContextModule], providers: [DiscountHandler] })
class DiscountModule {}

class MissingCommand extends Command<void> {}

@Injectable()
@Handles(CalculateQuote)
class DuplicateQuote implements CommandHandler<CalculateQuote> {
  execute() {
    return { totalCents: 0, correlationId: '', scopeId: '' };
  }
}

@Module({ providers: [DuplicateQuote] })
class DuplicateModule {}

describe('Scoped command bus', () => {
  it('discovers a non-exported handler and shares request-scoped DI per logical scope', async () => {
    const app = await Test.createTestingModule({
      imports: [ScopedCommandBusModule, DiscountModule],
    }).compile();
    await app.init();
    try {
      const bus = app.get(ScopedCommandBus);
      const first = bus.openScope({ correlationId: 'first' });
      const second = bus.openScope({ correlationId: 'second' });
      const [quote, audit, discount, other] = await Promise.all([
        first.execute(new CalculateQuote(3, 500)),
        first.execute(new InspectCommandScope()),
        first.execute(new DiscountCommand(1500)),
        second.execute(new CalculateQuote(2, 500)),
      ]);
      expect(quote).toEqual({
        totalCents: 1500,
        correlationId: 'first',
        scopeId: audit.scopeId,
      });
      expect(discount).toEqual({ discountCents: 150, scopeId: audit.scopeId });
      expect(other.correlationId).toBe('second');
      expect(other.scopeId).not.toBe(audit.scopeId);
      await expect(first.execute(new MissingCommand())).rejects.toBeInstanceOf(
        UnknownCommandError,
      );
    } finally {
      await app.close();
    }
  });

  it('rejects duplicate handlers during bootstrap instead of picking one arbitrarily', async () => {
    const app = await Test.createTestingModule({
      imports: [ScopedCommandBusModule, DuplicateModule],
    }).compile();
    await expect(app.init()).rejects.toThrow(
      'Duplicate command handler: CalculateQuote',
    );
  });
});
