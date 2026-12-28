import { Inject, Injectable } from '@nestjs/common';
import { TEXT_STAGES, TextStage } from './text-stage';

@Injectable()
export class PipelineService {
  private readonly stages: TextStage[];

  constructor(@Inject(TEXT_STAGES) stages: readonly TextStage[]) {
    if (new Set(stages.map((stage) => stage.name)).size !== stages.length) {
      throw new Error('Duplicate text stage name');
    }
    if (new Set(stages.map((stage) => stage.order)).size !== stages.length) {
      throw new Error('Duplicate text stage order');
    }
    this.stages = [...stages].sort((a, b) => a.order - b.order);
  }

  process(input: string) {
    let output = input;
    const steps: string[] = [];
    for (const stage of this.stages) {
      output = stage.execute(output);
      steps.push(stage.name);
    }
    return { output, steps };
  }
}
