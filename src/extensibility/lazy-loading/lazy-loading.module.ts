import { Module } from '@nestjs/common';
import { LazyLoadingController } from './lazy-loading.controller';
import { LazyReportService } from './lazy-report.service';

@Module({
  // HeavyReportModule is intentionally not an eager Nest module import.
  controllers: [LazyLoadingController],
  providers: [LazyReportService],
  exports: [LazyReportService],
})
export class LazyLoadingModule {}
