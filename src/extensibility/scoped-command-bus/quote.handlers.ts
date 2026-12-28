import { Inject, Injectable, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import {
  CommandHandler,
  Handles,
  type CommandContext,
} from './command.contract';
import {
  CalculateQuote,
  InspectCommandScope,
  QuoteResult,
} from './quote.commands';

@Injectable({ scope: Scope.REQUEST })
export class CommandAuditContext {
  readonly scopeId = randomUUID();

  constructor(@Inject(REQUEST) private readonly context: CommandContext) {}

  snapshot() {
    return { correlationId: this.context.correlationId, scopeId: this.scopeId };
  }
}

@Injectable()
@Handles(CalculateQuote)
export class CalculateQuoteHandler implements CommandHandler<CalculateQuote> {
  constructor(private readonly audit: CommandAuditContext) {}

  execute(command: CalculateQuote): QuoteResult {
    return {
      totalCents: command.quantity * command.unitPriceCents,
      ...this.audit.snapshot(),
    };
  }
}

@Injectable()
@Handles(InspectCommandScope)
export class InspectCommandScopeHandler implements CommandHandler<InspectCommandScope> {
  constructor(private readonly audit: CommandAuditContext) {}

  execute() {
    return this.audit.snapshot();
  }
}
