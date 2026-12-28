import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { InvoiceMissing } from './invoice.service';

@Catch(InvoiceMissing)
export class InvoiceErrorFilter implements ExceptionFilter<InvoiceMissing> {
  catch(_exception: InvoiceMissing, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.NOT_FOUND)
      .json({
        error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found' },
      });
  }
}
