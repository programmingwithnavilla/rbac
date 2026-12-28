import { Module } from '@nestjs/common';
import {
  AuditConsumer,
  ConsumerIdentity,
  MetricsConsumer,
  RequestIdentity,
  ScopeService,
  SingletonIdentity,
} from './scope.service';
import { ScopesController } from './scopes.controller';

@Module({
  controllers: [ScopesController],
  providers: [
    SingletonIdentity,
    RequestIdentity,
    ConsumerIdentity,
    AuditConsumer,
    MetricsConsumer,
    ScopeService,
  ],
  exports: [ScopeService, ConsumerIdentity],
})
export class ScopesModule {}
