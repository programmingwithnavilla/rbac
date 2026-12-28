import { Module } from '@nestjs/common';
import { CrossCuttingController } from './cross-cutting.controller';
import { EnvelopeInterceptor } from './envelope.interceptor';
import { InvoiceErrorFilter } from './invoice-error.filter';
import { InvoiceService } from './invoice.service';

@Module({
  controllers: [CrossCuttingController],
  providers: [InvoiceService, EnvelopeInterceptor, InvoiceErrorFilter],
})
export class CrossCuttingModule {}
