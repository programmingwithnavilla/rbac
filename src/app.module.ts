import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ExtensibilityModule } from './extensibility/extensibility.module';
import { RuntimePluginHostModule } from './extensibility/runtime-plugin-host/runtime-plugin-host.module';

@Module({
  imports: [ExtensibilityModule, RuntimePluginHostModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
