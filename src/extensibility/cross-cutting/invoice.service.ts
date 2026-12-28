import { Injectable } from '@nestjs/common';

export class InvoiceMissing extends Error {
  constructor() {
    super('Invoice not found');
  }
}

@Injectable()
export class InvoiceService {
  find(id: string) {
    if (id !== 'invoice-1') throw new InvoiceMissing();
    return { id, amountCents: 2500 };
  }
}
