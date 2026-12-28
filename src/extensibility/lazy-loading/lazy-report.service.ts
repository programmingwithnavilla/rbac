import { Injectable } from '@nestjs/common';
import { LazyModuleLoader } from '@nestjs/core';
import { HeavyReportModule, HeavyReportService } from './heavy-report.module';

@Injectable()
export class LazyReportService {
  private loading?: Promise<HeavyReportService>;
  private loaded = false;

  constructor(private readonly loader: LazyModuleLoader) {}

  status() {
    return { loaded: this.loaded };
  }

  async summarize(count: number) {
    const service = await this.load();
    return service.summarize(count);
  }

  private load(): Promise<HeavyReportService> {
    // Cache the in-flight promise too, so concurrent requests share initialization.
    this.loading ??= this.loader
      .load(() => HeavyReportModule)
      .then((module) => {
        const service = module.get(HeavyReportService);
        this.loaded = true;
        return service;
      })
      .catch((error: unknown) => {
        this.loading = undefined;
        throw error;
      });
    return this.loading;
  }
}
