import { DynamicModule, Module, Type } from '@nestjs/common';
import { PipelineController } from './pipeline.controller';
import { PipelineService } from './pipeline.service';
import {
  MaskEmails,
  NormalizeWhitespace,
  RequireContent,
  TEXT_STAGES,
  TextStage,
} from './text-stage';

@Module({
  controllers: [PipelineController],
  providers: [PipelineService],
  exports: [PipelineService],
})
export class PipelineModule {
  static register(extra: Type<TextStage>[] = []): DynamicModule {
    const stages = [NormalizeWhitespace, RequireContent, MaskEmails, ...extra];
    return {
      module: PipelineModule,
      providers: [
        ...stages,
        {
          provide: TEXT_STAGES,
          inject: stages,
          useFactory: (...items: TextStage[]) => items,
        },
      ],
    };
  }
}
