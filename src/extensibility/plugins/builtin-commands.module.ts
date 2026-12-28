import { Injectable, Module } from '@nestjs/common';
import { CommandHandler, CommandPlugin } from './command.plugin';

@Injectable()
@CommandPlugin('uppercase')
class UppercaseCommand implements CommandHandler {
  execute(input: string) {
    return input.toUpperCase();
  }
}

@Injectable()
@CommandPlugin('reverse')
class ReverseCommand implements CommandHandler {
  execute(input: string) {
    return Array.from(input).reverse().join('');
  }
}

// Plugins don't need to export their concrete providers to the host.
@Module({ providers: [UppercaseCommand, ReverseCommand] })
export class BuiltinCommandsModule {}
