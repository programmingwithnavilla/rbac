import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import {
  ContextAuditService,
  RequestContextController,
} from './request-context.controller';
import { RequestContextMiddleware } from './request-context.middleware';
import { RequestContextService } from './request-context.service';

@Module({
  controllers: [RequestContextController],
  providers: [RequestContextService, ContextAuditService],
  exports: [RequestContextService],
})
export class RequestContextModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestContextMiddleware)
      .forRoutes(RequestContextController);
  }
}
