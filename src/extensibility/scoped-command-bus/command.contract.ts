import { Type } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';

declare const RESULT: unique symbol;

/** A phantom type associates the result with a command, without runtime payload fields. */
export abstract class Command<TResult> {
  declare readonly [RESULT]: TResult;
}

export type CommandResult<C extends Command<unknown>> = C[typeof RESULT];

export interface CommandHandler<C extends Command<unknown>> {
  execute(command: C): CommandResult<C> | Promise<CommandResult<C>>;
}

export const HandlerMetadata =
  DiscoveryService.createDecorator<Type<Command<unknown>>>();

/** This decorator checks the handler contract at compile time. */
export function Handles<C extends Command<unknown>>(command: Type<C>) {
  return <T extends Type<CommandHandler<C>>>(target: T): void => {
    HandlerMetadata(command)(target);
  };
}

export interface CommandContext {
  readonly correlationId: string;
}

export interface CommandScope {
  execute<C extends Command<unknown>>(command: C): Promise<CommandResult<C>>;
}
