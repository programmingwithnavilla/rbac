import { Module } from '@nestjs/common';
import { CrossCuttingModule } from './cross-cutting/cross-cutting.module';
import { CustomProvidersModule } from './custom-providers/custom-providers.module';
import { DynamicConfigModule } from './dynamic-config/dynamic-config.module';
import { EventsModule } from './events/events.module';
import { FeatureRegistrationModule } from './feature-registration/feature-registration.module';
import { RequestContextModule } from './request-context/request-context.module';
import { LazyLoadingModule } from './lazy-loading/lazy-loading.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { PipesModule } from './pipes/pipes.module';
import { PluginsModule } from './plugins/plugins.module';
import { RbacModule } from './rbac/rbac.module';
import { ScopesModule } from './scopes/scopes.module';
import { StrategiesModule } from './strategies/strategies.module';
import { VersioningModule } from './versioning/versioning.module';
import { ScopedCommandBusModule } from './scoped-command-bus/scoped-command-bus.module';
import { WorkflowModule } from './workflow-engine/workflow.module';
import { OutboxModule } from './transactional-outbox/outbox.module';

@Module({
  imports: [
    CustomProvidersModule,
    StrategiesModule.register(),
    DynamicConfigModule,
    PluginsModule,
    PipelineModule.register(),
    EventsModule.register(),
    RbacModule.register(),
    CrossCuttingModule,
    PipesModule,
    ScopesModule,
    LazyLoadingModule,
    VersioningModule,
    FeatureRegistrationModule,
    RequestContextModule,
    ScopedCommandBusModule,
    WorkflowModule.register(),
    OutboxModule.register(),
  ],
})
export class ExtensibilityModule {}
