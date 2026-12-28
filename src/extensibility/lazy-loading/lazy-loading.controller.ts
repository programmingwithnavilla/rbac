import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { boundedInteger } from '../input';
import { LazyReportService } from './lazy-report.service';

@Controller('extensibility/lazy')
export class LazyLoadingController {
  constructor(private readonly reports: LazyReportService) {}

  @Get('status')
  status() {
    return this.reports.status();
  }

  @Get('report')
  report(@Query('count', ParseIntPipe) count: number) {
    return this.reports.summarize(boundedInteger(count, 'count', 1, 1000000));
  }
}
