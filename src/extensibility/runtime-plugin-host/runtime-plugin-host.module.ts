import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { JsonReportPluginModule } from './json-report.plugin';
import { RuntimePluginHostController } from './runtime-plugin-host.controller';
import { RuntimePluginErrorFilter } from './runtime-plugin-host.filter';
import { RuntimePluginHost } from './runtime-plugin-host.service';
import { TextReportPluginModule } from './text-report.plugin';

@Module({
  imports: [DiscoveryModule, JsonReportPluginModule, TextReportPluginModule],
  controllers: [RuntimePluginHostController],
  providers: [RuntimePluginHost, RuntimePluginErrorFilter],
  exports: [RuntimePluginHost],
})
export class RuntimePluginHostModule {}
