import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Scope,
} from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import {
  LifecycleFailure,
  PluginHostError,
  PluginState,
  PluginStatus,
  ReportArtifact,
  ReportInput,
  ReportPlugin,
  RuntimeReportPlugin,
} from './runtime-plugin.contract';

interface Slot {
  readonly id: string;
  readonly plugin: ReportPlugin;
  state: PluginState;
  inFlight: number;
  lastFailure?: LifecycleFailure;
  transition?: Promise<PluginStatus>;
  onDrained?: () => void;
}

function isReportPlugin(instance: unknown): instance is ReportPlugin {
  return (
    typeof instance === 'object' &&
    instance !== null &&
    'activate' in instance &&
    typeof instance.activate === 'function' &&
    'render' in instance &&
    typeof instance.render === 'function' &&
    'deactivate' in instance &&
    typeof instance.deactivate === 'function'
  );
}

/**
 * Owns the logical lifecycle, not Nest's DI container. Every transition
 * closes/opens its gate synchronously, before any async plugin work begins.
 */
@Injectable()
export class RuntimePluginHost implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RuntimePluginHost.name);
  private slots = new Map<string, Slot>();
  private closing = false;
  private shutdownPromise?: Promise<void>;

  constructor(private readonly discovery: DiscoveryService) {}

  onModuleInit() {
    // Validate a complete registry before publishing it.
    const slots = new Map<string, Slot>();

    for (const wrapper of this.discovery.getProviders({
      metadataKey: RuntimeReportPlugin.KEY,
    })) {
      if (wrapper.isAlias) continue;
      const id = this.discovery.getMetadataByDecorator(
        RuntimeReportPlugin,
        wrapper,
      );
      if (!id || !/^[a-z][a-z0-9-]{0,63}$/.test(id)) {
        throw new Error(`Invalid runtime report plugin id: ${id}`);
      }
      if (slots.has(id)) {
        throw new Error(`Duplicate runtime report plugin: ${id}`);
      }

      const instance: unknown = wrapper.instance;
      if (
        wrapper.scope === Scope.REQUEST ||
        wrapper.scope === Scope.TRANSIENT ||
        !wrapper.isDependencyTreeStatic() ||
        !isReportPlugin(instance)
      ) {
        throw new Error(
          `Runtime report plugin ${id} must be a singleton ReportPlugin`,
        );
      }

      slots.set(id, { id, plugin: instance, state: 'disabled', inFlight: 0 });
    }
    this.slots = slots;
  }

  list(): PluginStatus[] {
    return [...this.slots.values()]
      .map((slot) => this.snapshot(slot))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  status(id: string): PluginStatus {
    return this.snapshot(this.find(id));
  }

  async enable(id: string): Promise<PluginStatus> {
    const slot = this.find(id);
    if (this.closing) throw new PluginHostError('HOST_CLOSING', id);
    if (slot.state === 'active') return this.snapshot(slot);
    if (slot.state === 'enabling') return this.pending(slot);
    // Failed plugins require successful cleanup before reactivation.
    if (slot.state !== 'disabled') {
      throw new PluginHostError('TRANSITION_CONFLICT', id);
    }
    return this.transition(
      slot,
      'enabling',
      'active',
      'ACTIVATION_FAILED',
      () => slot.plugin.activate(),
    );
  }

  async disable(id: string): Promise<PluginStatus> {
    const slot = this.find(id);
    if (slot.state === 'disabled') return this.snapshot(slot);
    if (slot.state === 'draining') return this.pending(slot);
    if (slot.state === 'enabling') {
      throw new PluginHostError('TRANSITION_CONFLICT', id);
    }
    // Both active and failed plugins must be cleaned up. The latter can have
    // partially allocated resources or a previously failed deactivate hook.
    return this.transition(
      slot,
      'draining',
      'disabled',
      'DEACTIVATION_FAILED',
      async () => {
        await this.waitForDrain(slot);
        await slot.plugin.deactivate();
      },
    );
  }

  async render(id: string, input: ReportInput): Promise<ReportArtifact> {
    const slot = this.find(id);
    if (this.closing) throw new PluginHostError('HOST_CLOSING', id);
    if (slot.state !== 'active')
      throw new PluginHostError('PLUGIN_UNAVAILABLE', id);

    // Check state and acquire an invocation in the same synchronous section.
    // Once disable() sets draining, no later call can acquire this slot.
    slot.inFlight++;
    try {
      return await slot.plugin.render(input);
    } catch {
      throw new PluginHostError('EXECUTION_FAILED', id);
    } finally {
      slot.inFlight--;
      if (slot.inFlight === 0) {
        const onDrained = slot.onDrained;
        slot.onDrained = undefined;
        onDrained?.();
      }
    }
  }

  onModuleDestroy(): Promise<void> {
    this.closing = true;
    return (this.shutdownPromise ??= this.shutdown());
  }

  private async shutdown() {
    const slots = [...this.slots.values()];
    const results = await Promise.allSettled(
      slots.map(async (slot) => {
        // An activation that was already admitted may finish; no new renders
        // can enter after closing=true. Cleanup even if activation failed.
        if (slot.state === 'enabling') {
          try {
            await this.pending(slot);
          } catch {
            // disable() retries cleanup of the quarantined failed slot.
          }
        }
        await this.disable(slot.id);
      }),
    );
    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected') {
        const id = slots[index].id;
        this.logger.error(`Plugin cleanup failed during shutdown: ${id}`);
      }
    }
  }

  private transition(
    slot: Slot,
    transient: 'enabling' | 'draining',
    target: 'active' | 'disabled',
    failure: LifecycleFailure,
    work: () => void | Promise<void>,
  ): Promise<PluginStatus> {
    // Reserve the transition before invoking hooks. Simultaneous identical
    // requests share the same promise; opposing commands fail with conflict.
    slot.state = transient;
    const transition = Promise.resolve()
      .then(work)
      .then(
        () => {
          slot.transition = undefined;
          slot.lastFailure = undefined;
          slot.state = target;
          return this.snapshot(slot);
        },
        () => {
          slot.transition = undefined;
          slot.lastFailure = failure;
          slot.state = 'failed';
          throw new PluginHostError(failure, slot.id);
        },
      );
    slot.transition = transition;
    return transition;
  }

  private waitForDrain(slot: Slot): Promise<void> {
    if (slot.inFlight === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      slot.onDrained = resolve;
    });
  }

  private pending(slot: Slot): Promise<PluginStatus> {
    if (!slot.transition)
      throw new Error(`Missing transition for plugin ${slot.id}`);
    return slot.transition;
  }

  private find(id: string): Slot {
    const slot = this.slots.get(id);
    if (!slot) throw new PluginHostError('PLUGIN_NOT_FOUND', id);
    return slot;
  }

  private snapshot(slot: Slot): PluginStatus {
    return {
      id: slot.id,
      state: slot.state,
      inFlight: slot.inFlight,
      ...(slot.lastFailure ? { lastFailure: slot.lastFailure } : {}),
    };
  }
}
