import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { PipelineService } from './pipeline.service';

@Controller('extensibility/pipeline')
export class PipelineController {
  constructor(private readonly pipeline: PipelineService) {}

  @Post()
  process(@Body('text') text: unknown) {
    if (typeof text !== 'string' || text.length > 2000) {
      throw new BadRequestException(
        'text must be a string (max 2000 characters)',
      );
    }
    return this.pipeline.process(text);
  }
}
