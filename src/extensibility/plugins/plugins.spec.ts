import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CommandHandler, CommandPlugin } from './command.plugin';
import { PluginRegistry } from './plugin-registry.service';
import { PluginsModule } from './plugins.module';

@Injectable()
@CommandPlugin('length')
class LengthPlugin implements CommandHandler {
  execute(input: string) {
    return String(input.length);
  }
}

@Module({ providers: [LengthPlugin] })
class ExternalPluginModule {}

describe('Plugin discovery', () => {
  it('finds a plugin in another module without reconfiguring the host', async () => {
    const module = await Test.createTestingModule({
      imports: [PluginsModule, ExternalPluginModule],
    }).compile();
    await module.init();
    const registry = module.get(PluginRegistry);
    expect(registry.list()).toEqual(['length', 'reverse', 'uppercase']);
    expect(registry.execute('length', 'hello').result).toBe('5');
    expect(() => registry.execute('missing', 'hello')).toThrow(
      'Unknown command plugin',
    );
    await module.close();
  });
});

@Injectable()
@CommandPlugin('reverse')
class DuplicatePlugin implements CommandHandler {
  execute(input: string) {
    return input;
  }
}

@Module({ providers: [DuplicatePlugin] })
class DuplicatePluginModule {}

describe('Plugin registration safety', () => {
  it('fails startup if two plugins claim the same command', async () => {
    const module = await Test.createTestingModule({
      imports: [PluginsModule, DuplicatePluginModule],
    }).compile();
    // No resources were opened; Nest close() would rethrow the failed init promise.
    await expect(module.init()).rejects.toThrow(
      'Invalid or duplicate command plugin: reverse',
    );
  });
});
