import { DiscoveryService } from '@nestjs/core';

export const CommandPlugin = DiscoveryService.createDecorator<string>();

export interface CommandHandler {
  execute(input: string): string;
}
