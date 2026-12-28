import { DiscoveryService } from '@nestjs/core';

/** Plugins are trusted, DI-managed providers, discovered at application bootstrap. */
export const RuntimeReportPlugin = DiscoveryService.createDecorator<string>();

export interface ReportEntry {
  readonly label: string;
  readonly value: string;
}

export interface ReportInput {
  readonly title: string;
  readonly entries: readonly ReportEntry[];
}

export interface ReportArtifact {
  readonly mediaType: string;
  readonly body: string;
}

/**
 * A plugin may initialize/release its own resources. Cleanup must be idempotent
 * and safe after partially successful activation.
 */
export interface ReportPlugin {
  activate(): void | Promise<void>;
  render(input: ReportInput): ReportArtifact | Promise<ReportArtifact>;
  deactivate(): void | Promise<void>;
}

export type PluginState =
  'disabled' | 'enabling' | 'active' | 'draining' | 'failed';
export type LifecycleFailure = 'ACTIVATION_FAILED' | 'DEACTIVATION_FAILED';

export interface PluginStatus {
  readonly id: string;
  readonly state: PluginState;
  readonly inFlight: number;
  readonly lastFailure?: LifecycleFailure;
}

export type PluginErrorCode =
  | 'PLUGIN_NOT_FOUND'
  | 'PLUGIN_UNAVAILABLE'
  | 'TRANSITION_CONFLICT'
  | 'HOST_CLOSING'
  | LifecycleFailure
  | 'EXECUTION_FAILED';

export class PluginHostError extends Error {
  constructor(
    readonly code: PluginErrorCode,
    readonly pluginId: string,
  ) {
    // Don't expose the private error raised by the plugin.
    super(`${code}: ${pluginId}`);
    this.name = 'PluginHostError';
  }
}
