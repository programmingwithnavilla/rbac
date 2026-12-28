import { Injectable, Module, Scope } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PluginHostError,
  ReportArtifact,
  ReportInput,
  ReportPlugin,
  RuntimeReportPlugin,
} from './runtime-plugin.contract';
import { RuntimePluginHostModule } from './runtime-plugin-host.module';
import { RuntimePluginHost } from './runtime-plugin-host.service';

function latch() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

const report: ReportInput = {
  title: 'Summary',
  entries: [{ label: 'Count', value: '42' }],
};

const active = (id: string, inFlight = 0) => ({
  id,
  state: 'active',
  inFlight,
});

@Injectable()
@RuntimeReportPlugin('controlled')
class ControlledPlugin implements ReportPlugin {
  readonly activationStarted = latch();
  readonly activationRelease = latch();
  readonly firstRenderRelease = latch();
  readonly secondRenderRelease = latch();
  readonly deactivationStarted = latch();
  readonly deactivationRelease = latch();

  activationCalls = 0;
  renderCalls = 0;
  deactivationCalls = 0;

  async activate() {
    this.activationCalls++;
    this.activationStarted.release();
    await this.activationRelease.promise;
  }

  async render(input: ReportInput): Promise<ReportArtifact> {
    this.renderCalls++;
    await (input.title === 'first'
      ? this.firstRenderRelease.promise
      : this.secondRenderRelease.promise);
    return { mediaType: 'text/plain', body: input.title };
  }

  async deactivate() {
    this.deactivationCalls++;
    this.deactivationStarted.release();
    await this.deactivationRelease.promise;
  }

  releaseAll() {
    this.activationRelease.release();
    this.firstRenderRelease.release();
    this.secondRenderRelease.release();
    this.deactivationRelease.release();
  }
}

// A feature-owned provider. It does not import the host or export the plugin.
@Module({ providers: [ControlledPlugin] })
class ExternalPluginModule {}

@Injectable()
@RuntimeReportPlugin('flaky')
class FlakyPlugin implements ReportPlugin {
  activationFails = true;
  deactivationFails = true;
  renderFails = true;
  resourceOpen = false;
  activationCalls = 0;
  deactivationCalls = 0;

  activate() {
    this.activationCalls++;
    this.resourceOpen = true;
    if (this.activationFails) throw new Error('private activation detail');
  }

  deactivate() {
    this.deactivationCalls++;
    if (this.deactivationFails) throw new Error('private cleanup detail');
    this.resourceOpen = false;
  }

  render(): ReportArtifact {
    if (this.renderFails) throw new Error('private renderer detail');
    return { mediaType: 'text/plain', body: 'ok' };
  }
}

@Module({ providers: [FlakyPlugin] })
class FlakyPluginModule {}

@Injectable()
@RuntimeReportPlugin('json')
class DuplicatePlugin implements ReportPlugin {
  activate() {}
  deactivate() {}
  render(): ReportArtifact {
    return { mediaType: 'text/plain', body: '' };
  }
}

@Module({ providers: [DuplicatePlugin] })
class DuplicatePluginModule {}

@Injectable({ scope: Scope.REQUEST })
@RuntimeReportPlugin('request-scoped')
class RequestScopedPlugin implements ReportPlugin {
  activate() {}
  deactivate() {}
  render(): ReportArtifact {
    return { mediaType: 'text/plain', body: '' };
  }
}

@Module({ providers: [RequestScopedPlugin] })
class InvalidScopeModule {}

describe('Runtime plugin host', () => {
  it('discovers private providers, starts disabled and enables them without rebuilding the app', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule],
    }).compile();
    await module.init();
    try {
      const host = module.get(RuntimePluginHost);
      expect(host.list()).toEqual([
        { id: 'json', state: 'disabled', inFlight: 0 },
        { id: 'text', state: 'disabled', inFlight: 0 },
      ]);
      await expect(host.render('text', report)).rejects.toMatchObject({
        code: 'PLUGIN_UNAVAILABLE',
      });
      await expect(host.enable('missing')).rejects.toMatchObject({
        code: 'PLUGIN_NOT_FOUND',
      });

      await expect(host.enable('text')).resolves.toEqual(active('text'));
      await expect(host.enable('text')).resolves.toEqual(active('text'));
      await expect(host.render('text', report)).resolves.toEqual({
        mediaType: 'text/plain',
        body: 'Summary\nCount: 42',
      });
      await expect(host.enable('json')).resolves.toEqual(active('json'));
      await expect(host.render('json', report)).resolves.toEqual({
        mediaType: 'application/json',
        body: JSON.stringify(report),
      });
      await expect(host.disable('text')).resolves.toEqual({
        id: 'text',
        state: 'disabled',
        inFlight: 0,
      });
      await expect(host.disable('text')).resolves.toEqual({
        id: 'text',
        state: 'disabled',
        inFlight: 0,
      });
      // Disabling text does not affect a different plugin.
      await expect(host.render('json', report)).resolves.toEqual({
        mediaType: 'application/json',
        body: JSON.stringify(report),
      });
      await expect(host.enable('text')).resolves.toEqual(active('text'));
    } finally {
      await module.close();
    }
  });

  it('coalesces concurrent lifecycle commands and waits for every admitted render before teardown', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule, ExternalPluginModule],
    }).compile();
    await module.init();

    const host = module.get(RuntimePluginHost);
    const plugin = module.get(ControlledPlugin);

    try {
      expect(host.list().map((status) => status.id)).toContain('controlled');
      const enablingA = host.enable('controlled');
      const enablingB = host.enable('controlled');

      await plugin.activationStarted.promise;
      expect(plugin.activationCalls).toBe(1);
      expect(host.status('controlled')).toEqual({
        id: 'controlled',
        state: 'enabling',
        inFlight: 0,
      });
      await expect(host.render('controlled', report)).rejects.toMatchObject({
        code: 'PLUGIN_UNAVAILABLE',
      });
      await expect(host.disable('controlled')).rejects.toMatchObject({
        code: 'TRANSITION_CONFLICT',
      });

      plugin.activationRelease.release();
      await expect(Promise.all([enablingA, enablingB])).resolves.toEqual([
        active('controlled'),
        active('controlled'),
      ]);

      const first = host.render('controlled', { ...report, title: 'first' });
      const second = host.render('controlled', { ...report, title: 'second' });
      expect(plugin.renderCalls).toBe(2);
      expect(host.status('controlled')).toEqual(active('controlled', 2));

      const disablingA = host.disable('controlled');
      const disablingB = host.disable('controlled');
      expect(host.status('controlled')).toEqual({
        id: 'controlled',
        state: 'draining',
        inFlight: 2,
      });
      await expect(host.render('controlled', report)).rejects.toMatchObject({
        code: 'PLUGIN_UNAVAILABLE',
      });
      await expect(host.enable('controlled')).rejects.toMatchObject({
        code: 'TRANSITION_CONFLICT',
      });
      expect(plugin.deactivationCalls).toBe(0);

      plugin.firstRenderRelease.release();
      await expect(first).resolves.toEqual({
        mediaType: 'text/plain',
        body: 'first',
      });
      expect(host.status('controlled').inFlight).toBe(1);
      expect(plugin.deactivationCalls).toBe(0);

      plugin.secondRenderRelease.release();
      await expect(second).resolves.toEqual({
        mediaType: 'text/plain',
        body: 'second',
      });
      await plugin.deactivationStarted.promise;
      expect(plugin.deactivationCalls).toBe(1);
      expect(host.status('controlled')).toEqual({
        id: 'controlled',
        state: 'draining',
        inFlight: 0,
      });

      plugin.deactivationRelease.release();
      const disabled = { id: 'controlled', state: 'disabled', inFlight: 0 };
      await expect(Promise.all([disablingA, disablingB])).resolves.toEqual([
        disabled,
        disabled,
      ]);
      expect(plugin.deactivationCalls).toBe(1);
    } finally {
      // Always release controlled async work before tearing down the fixture.
      plugin.releaseAll();
      await module.close();
    }
  });

  it('quarantines partially activated and failed-cleanup plugins, and requires cleanup before retry', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule, FlakyPluginModule],
    }).compile();
    await module.init();

    const host = module.get(RuntimePluginHost);
    const plugin = module.get(FlakyPlugin);
    try {
      await expect(host.enable('flaky')).rejects.toEqual(
        new PluginHostError('ACTIVATION_FAILED', 'flaky'),
      );
      expect(plugin.resourceOpen).toBe(true);
      expect(host.status('flaky')).toEqual({
        id: 'flaky',
        state: 'failed',
        inFlight: 0,
        lastFailure: 'ACTIVATION_FAILED',
      });
      await expect(host.enable('flaky')).rejects.toMatchObject({
        code: 'TRANSITION_CONFLICT',
      });
      await expect(host.render('flaky', report)).rejects.toMatchObject({
        code: 'PLUGIN_UNAVAILABLE',
      });
      expect(plugin.activationCalls).toBe(1);

      await expect(host.disable('flaky')).rejects.toEqual(
        new PluginHostError('DEACTIVATION_FAILED', 'flaky'),
      );
      expect(host.status('flaky')).toMatchObject({
        state: 'failed',
        lastFailure: 'DEACTIVATION_FAILED',
      });

      plugin.deactivationFails = false;
      await expect(host.disable('flaky')).resolves.toEqual({
        id: 'flaky',
        state: 'disabled',
        inFlight: 0,
      });
      expect(plugin.resourceOpen).toBe(false);
      expect(plugin.deactivationCalls).toBe(2);

      plugin.activationFails = false;
      await expect(host.enable('flaky')).resolves.toEqual(active('flaky'));

      // A render failure releases the invocation, does not disable a plugin,
      // and redacts the private exception details.
      await expect(host.render('flaky', report)).rejects.toEqual(
        new PluginHostError('EXECUTION_FAILED', 'flaky'),
      );
      expect(host.status('flaky')).toEqual(active('flaky'));

      plugin.renderFails = false;
      await expect(host.render('flaky', report)).resolves.toEqual({
        mediaType: 'text/plain',
        body: 'ok',
      });
    } finally {
      plugin.deactivationFails = false;
      await module.close();
      expect(plugin.resourceOpen).toBe(false);
    }
  });

  it('closes the invocation gate during shutdown and cleans up active plugins', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule, ExternalPluginModule],
    }).compile();
    await module.init();
    const host = module.get(RuntimePluginHost);
    const plugin = module.get(ControlledPlugin);

    try {
      plugin.activationRelease.release();
      await host.enable('controlled');
      const rendering = host.render('controlled', {
        ...report,
        title: 'first',
      });
      const shutdown = host.onModuleDestroy();

      await expect(host.enable('text')).rejects.toMatchObject({
        code: 'HOST_CLOSING',
      });
      await expect(host.render('controlled', report)).rejects.toMatchObject({
        code: 'HOST_CLOSING',
      });
      expect(host.status('controlled')).toEqual({
        id: 'controlled',
        state: 'draining',
        inFlight: 1,
      });
      expect(plugin.deactivationCalls).toBe(0);

      plugin.firstRenderRelease.release();
      await rendering;
      await plugin.deactivationStarted.promise;
      plugin.deactivationRelease.release();
      await shutdown;
      expect(host.status('controlled')).toEqual({
        id: 'controlled',
        state: 'disabled',
        inFlight: 0,
      });
    } finally {
      plugin.releaseAll();
      await module.close();
    }
    expect(plugin.deactivationCalls).toBe(1);
  });

  it('rejects duplicate plugin identifiers at bootstrap instead of silently overriding', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule, DuplicatePluginModule],
    }).compile();
    await expect(module.init()).rejects.toThrow(
      'Duplicate runtime report plugin: json',
    );
    // No hooks activated resources; Nest close() would rethrow the failed init.
  });

  it('rejects request-scoped instances whose lifecycle cannot be process-wide', async () => {
    const module = await Test.createTestingModule({
      imports: [RuntimePluginHostModule, InvalidScopeModule],
    }).compile();
    await expect(module.init()).rejects.toThrow(
      'Runtime report plugin request-scoped must be a singleton ReportPlugin',
    );
  });
});
