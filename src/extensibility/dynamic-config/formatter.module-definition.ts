import { ConfigurableModuleBuilder } from '@nestjs/common';

export interface FormatterOptions {
  prefix: string;
  uppercase: boolean;
}

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<FormatterOptions>()
    .setClassMethodName('register')
    .build();
