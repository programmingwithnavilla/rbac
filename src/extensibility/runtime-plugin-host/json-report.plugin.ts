import { Injectable, Module } from '@nestjs/common';
import {
  ReportArtifact,
  ReportInput,
  ReportPlugin,
  RuntimeReportPlugin,
} from './runtime-plugin.contract';

@Injectable()
@RuntimeReportPlugin('json')
class JsonReportPlugin implements ReportPlugin {
  // A stateless adapter has nothing to initialize or tear down.
  activate() {}
  deactivate() {}

  render(report: ReportInput): ReportArtifact {
    return { mediaType: 'application/json', body: JSON.stringify(report) };
  }
}

// No concrete provider export: discovery makes the plugin visible to the host.
@Module({ providers: [JsonReportPlugin] })
export class JsonReportPluginModule {}
