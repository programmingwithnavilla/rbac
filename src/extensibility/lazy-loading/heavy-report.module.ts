import { Injectable, Module } from '@nestjs/common';

@Injectable()
export class HeavyReportService {
  // A stand-in for a costly optional feature; no artificial sleep or real I/O.
  summarize(count: number) {
    return { count, sum: (count * (count + 1)) / 2 };
  }
}

@Module({ providers: [HeavyReportService], exports: [HeavyReportService] })
export class HeavyReportModule {}
