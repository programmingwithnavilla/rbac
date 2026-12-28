import { Command } from './command.contract';

export interface QuoteResult {
  totalCents: number;
  correlationId: string;
  scopeId: string;
}

export class CalculateQuote extends Command<QuoteResult> {
  constructor(
    readonly quantity: number,
    readonly unitPriceCents: number,
  ) {
    super();
  }
}

export class InspectCommandScope extends Command<{
  correlationId: string;
  scopeId: string;
}> {}
