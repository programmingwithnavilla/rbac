import { Injectable, Module } from '@nestjs/common';
import {
  ReportArtifact,
  ReportEntry,
  ReportInput,
  ReportPlugin,
  RuntimeReportPlugin,
} from './runtime-plugin.contract';

@Injectable()
class TextLayout {
  compile(): (entry: ReportEntry) => string {
    return (entry) => `${entry.label}: ${entry.value}`;
  }
}

@Injectable()
@RuntimeReportPlugin('text')
class TextReportPlugin implements ReportPlugin {
  private renderEntry?: (entry: ReportEntry) => string;

  constructor(private readonly layout: TextLayout) {}

  activate() {
    // Represents a reusable plugin-owned resource.
    this.renderEntry = this.layout.compile();
  }

  deactivate() {
    this.renderEntry = undefined;
  }

  render(report: ReportInput): ReportArtifact {
    if (!this.renderEntry) throw new Error('Text renderer is not initialized');
    return {
      mediaType: 'text/plain',
      body: [report.title, ...report.entries.map(this.renderEntry)].join('\n'),
    };
  }
}

@Module({ providers: [TextLayout, TextReportPlugin] })
export class TextReportPluginModule {}
