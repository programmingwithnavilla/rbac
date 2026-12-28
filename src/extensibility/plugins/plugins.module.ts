import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { BuiltinCommandsModule } from './builtin-commands.module';
import { PluginRegistry } from './plugin-registry.service';
import { PluginsController } from './plugins.controller';

@Module({
  imports: [DiscoveryModule, BuiltinCommandsModule],
  controllers: [PluginsController],
  providers: [PluginRegistry],
  exports: [PluginRegistry],
})
export class PluginsModule {}
