import { Module } from '@nestjs/common';
import { ConfigurableModuleClass } from './formatter.module-definition';
import { FormatterService } from './formatter.service';

@Module({ providers: [FormatterService], exports: [FormatterService] })
export class FormatterModule extends ConfigurableModuleClass {}
