import {
  BadRequestException,
  Injectable,
  OnModuleInit,
  Scope,
} from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { CommandHandler, CommandPlugin } from './command.plugin';

function isCommandHandler(instance: unknown): instance is CommandHandler {
  return (
    typeof instance === 'object' &&
    instance !== null &&
    'execute' in instance &&
    typeof instance.execute === 'function'
  );
}

@Injectable()
export class PluginRegistry implements OnModuleInit {
  private readonly commands = new Map<string, CommandHandler>();

  constructor(private readonly discovery: DiscoveryService) {}

  onModuleInit() {
    for (const wrapper of this.discovery.getProviders({
      metadataKey: CommandPlugin.KEY,
    })) {
      if (wrapper.isAlias) continue;
      const name = this.discovery.getMetadataByDecorator(
        CommandPlugin,
        wrapper,
      );
      if (!name || this.commands.has(name))
        throw new Error(`Invalid or duplicate command plugin: ${name}`);
      const instance: unknown = wrapper.instance;
      if (
        wrapper.scope === Scope.TRANSIENT ||
        wrapper.scope === Scope.REQUEST ||
        !wrapper.isDependencyTreeStatic() ||
        !isCommandHandler(instance)
      ) {
        throw new Error(
          `Command plugin ${name} must be a singleton CommandHandler`,
        );
      }
      this.commands.set(name, instance);
    }
  }

  list() {
    return [...this.commands.keys()].sort();
  }

  execute(name: string, input: string) {
    const handler = this.commands.get(name);
    if (!handler)
      throw new BadRequestException(`Unknown command plugin: ${name}`);
    return { command: name, result: handler.execute(input) };
  }
}
