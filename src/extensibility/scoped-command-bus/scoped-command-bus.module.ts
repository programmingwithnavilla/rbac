import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import {
  CalculateQuoteHandler,
  CommandAuditContext,
  InspectCommandScopeHandler,
} from './quote.handlers';
import { ScopedCommandBusController } from './scoped-command-bus.controller';
import { ScopedCommandBus } from './scoped-command-bus.service';

@Module({
  providers: [CommandAuditContext],
  exports: [CommandAuditContext],
})
export class CommandContextModule {}

@Module({
  imports: [CommandContextModule],
  providers: [CalculateQuoteHandler, InspectCommandScopeHandler],
})
class QuoteHandlersModule {}

@Module({
  imports: [DiscoveryModule, QuoteHandlersModule],
  controllers: [ScopedCommandBusController],
  providers: [ScopedCommandBus],
  exports: [ScopedCommandBus],
})
export class ScopedCommandBusModule {}
