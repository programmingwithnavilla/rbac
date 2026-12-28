import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ExtensibilityModule } from './extensibility/extensibility.module';
import { RuntimePluginHostModule } from './extensibility/runtime-plugin-host/runtime-plugin-host.module';
import { GenericCrudExamplesModule } from './extensibility/generic-crud/generic-crud-examples.module';

@Module({
  imports: [
    ExtensibilityModule,
    RuntimePluginHostModule,
    GenericCrudExamplesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
