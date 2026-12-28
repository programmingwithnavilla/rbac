import {
  BadRequestException,
  Injectable,
  PipeTransform,
  Type,
  mixin,
} from '@nestjs/common';
import { requiredText } from '../input';

export interface IdentifierOptions {
  separator: '-' | '_';
  maxLength: number;
}

@Injectable()
export class IdentifierNormalizer {
  normalize(value: string, separator: IdentifierOptions['separator']) {
    return value
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/ +/g, separator);
  }
}

/** Per-route pipe configuration, with actual DI inside the generated class. */
export function createIdentifierPipe(
  options: IdentifierOptions,
): Type<PipeTransform<unknown, string>> {
  if (!Number.isSafeInteger(options.maxLength) || options.maxLength < 1) {
    throw new Error('maxLength must be a positive integer');
  }

  @Injectable()
  class IdentifierPipe implements PipeTransform<unknown, string> {
    constructor(private readonly normalizer: IdentifierNormalizer) {}

    transform(value: unknown) {
      const identifier = this.normalizer.normalize(
        requiredText(value, 'name'),
        options.separator,
      );
      if (!identifier || identifier.length > options.maxLength) {
        throw new BadRequestException(
          `Identifier must contain 1-${options.maxLength} ASCII characters after normalization`,
        );
      }
      return identifier;
    }
  }

  return mixin(IdentifierPipe);
}
