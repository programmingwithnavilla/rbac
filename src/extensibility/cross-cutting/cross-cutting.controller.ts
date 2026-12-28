import {
  Controller,
  Get,
  Param,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { Envelope, EnvelopeInterceptor } from './envelope.interceptor';
import { InvoiceErrorFilter } from './invoice-error.filter';
import { InvoiceService } from './invoice.service';

@Controller('extensibility/cross-cutting')
@UseInterceptors(EnvelopeInterceptor)
@UseFilters(InvoiceErrorFilter)
export class CrossCuttingController {
  constructor(private readonly invoices: InvoiceService) {}

  @Get('plain')
  plain() {
    return { status: 'ok' };
  }

  @Get('invoices/:id')
  @Envelope('invoice.v1')
  invoice(@Param('id') id: string) {
    return this.invoices.find(id);
  }
}
