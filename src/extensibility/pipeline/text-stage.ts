import { BadRequestException, Injectable } from '@nestjs/common';

export const TEXT_STAGES = Symbol('TEXT_STAGES');

export interface TextStage {
  readonly name: string;
  readonly order: number;
  execute(text: string): string;
}

@Injectable()
export class NormalizeWhitespace implements TextStage {
  readonly name = 'normalize-whitespace';
  readonly order = 10;
  execute(text: string) {
    return text.trim().replace(/\s+/g, ' ');
  }
}

@Injectable()
export class RequireContent implements TextStage {
  readonly name = 'require-content';
  readonly order = 20;
  execute(text: string) {
    if (!text.trim())
      throw new BadRequestException(
        'Text must not be blank after normalization',
      );
    return text;
  }
}

@Injectable()
export class MaskEmails implements TextStage {
  readonly name = 'mask-emails';
  readonly order = 30;
  execute(text: string) {
    return text.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]');
  }
}
