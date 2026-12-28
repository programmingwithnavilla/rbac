import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PipelineModule } from './pipeline.module';
import { PipelineService } from './pipeline.service';
import { TextStage } from './text-stage';

@Injectable()
class AddPrefix implements TextStage {
  readonly name = 'add-prefix';
  readonly order = 40;
  execute(text: string) {
    return 'clean: ' + text;
  }
}

describe('Pipeline', () => {
  it('runs extensions in order and fails fast on invalid input', async () => {
    const module = await Test.createTestingModule({
      imports: [PipelineModule.register([AddPrefix])],
    }).compile();
    const pipeline = module.get(PipelineService);
    expect(pipeline.process('  contact   test@example.com ')).toEqual({
      output: 'clean: contact [email]',
      steps: [
        'normalize-whitespace',
        'require-content',
        'mask-emails',
        'add-prefix',
      ],
    });
    expect(() => pipeline.process('   ')).toThrow('Text must not be blank');
    await module.close();
  });

  it('rejects ambiguous execution order', () => {
    expect(
      () =>
        new PipelineService([
          { name: 'one', order: 10, execute: (text) => text },
          { name: 'two', order: 10, execute: (text) => text },
        ]),
    ).toThrow('Duplicate text stage order');
  });
});
