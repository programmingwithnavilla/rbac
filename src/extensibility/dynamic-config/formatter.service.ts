import { Inject, Injectable } from '@nestjs/common';
import {
  type FormatterOptions,
  MODULE_OPTIONS_TOKEN,
} from './formatter.module-definition';

@Injectable()
export class FormatterService {
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: FormatterOptions,
  ) {}

  format(message: string) {
    return {
      message:
        this.options.prefix +
        (this.options.uppercase ? message.toUpperCase() : message),
    };
  }
}
