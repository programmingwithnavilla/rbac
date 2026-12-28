import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ExtensibilityModule } from './extensibility/extensibility.module';

@Module({
  imports: [ExtensibilityModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
