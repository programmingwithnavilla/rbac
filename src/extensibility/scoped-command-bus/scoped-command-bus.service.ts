import { Injectable, OnModuleInit, Type } from '@nestjs/common';
import {
  ContextId,
  ContextIdFactory,
  DiscoveryService,
  ModuleRef,
} from '@nestjs/core';
import {
  Command,
  CommandContext,
  CommandHandler,
  CommandResult,
  CommandScope,
  HandlerMetadata,
} from './command.contract';

export class UnknownCommandError extends Error {
  constructor(commandName: string) {
    super(`No handler registered for command ${commandName}`);
  }
}

/**
 * The only service-locator boundary: commands are runtime-discovered,
 * but the feature handlers still use ordinary constructor injection.
 */
@Injectable()
export class ScopedCommandBus implements OnModuleInit {
  private registry = new Map<
    Type<Command<unknown>>,
    Type<CommandHandler<Command<unknown>>>
  >();

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit() {
    const registry = new Map<
      Type<Command<unknown>>,
      Type<CommandHandler<Command<unknown>>>
    >();

    for (const wrapper of this.discovery.getProviders({
      metadataKey: HandlerMetadata.KEY,
    })) {
      if (wrapper.isAlias) continue;
      const command = this.discovery.getMetadataByDecorator(
        HandlerMetadata,
        wrapper,
      );
      const prototype: unknown = wrapper.metatype?.prototype;
      if (
        !command ||
        typeof wrapper.metatype !== 'function' ||
        typeof prototype !== 'object' ||
        prototype === null ||
        !('execute' in prototype) ||
        typeof prototype.execute !== 'function'
      ) {
        throw new Error('Invalid command handler registration');
      }
      // Resolving a non-unique token across modules would be ambiguous.
      // Require handlers to be registered using their own class as provider token.
      if (wrapper.token !== wrapper.metatype) {
        throw new Error(
          `Command handler ${wrapper.metatype.name} must use its class token`,
        );
      }
      if (registry.has(command)) {
        throw new Error(`Duplicate command handler: ${command.name}`);
      }
      registry.set(
        command,
        wrapper.metatype as Type<CommandHandler<Command<unknown>>>,
      );
    }

    this.registry = registry;
  }

  openScope(context: CommandContext): CommandScope {
    const id = ContextIdFactory.create();
    // REQUEST is resolved inside this logical command scope, not from an HTTP header.
    this.moduleRef.registerRequestByContextId(
      Object.freeze({ ...context }),
      id,
    );
    return {
      execute: <C extends Command<unknown>>(command: C) =>
        this.executeInScope(command, id),
    };
  }

  private async executeInScope<C extends Command<unknown>>(
    command: C,
    id: ContextId,
  ): Promise<CommandResult<C>> {
    const commandType = command.constructor as Type<C>;
    const token = this.registry.get(commandType);
    if (!token) throw new UnknownCommandError(commandType.name);

    // Every command has exactly one registered class token. @Handles checks the
    // command/result association before the registry erases its concrete type.
    const handler = await this.moduleRef.resolve(token, id, { strict: false });
    return await handler.execute(command);
  }
}
