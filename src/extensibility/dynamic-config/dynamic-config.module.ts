import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { requiredText } from '../input';
import { FormatterModule } from './formatter.module';
import { FormatterService } from './formatter.service';

@Controller('extensibility/config/plain')
class PlainFormatterController {
  constructor(private readonly formatter: FormatterService) {}
  @Get()
  format(@Query('message') message: unknown) {
    return this.formatter.format(requiredText(message, 'message'));
  }
}

@Module({
  imports: [FormatterModule.register({ prefix: 'plain: ', uppercase: false })],
  controllers: [PlainFormatterController],
})
class PlainFormatterModule {}

@Injectable()
class FormatterSettings {
  getOptions() {
    return { prefix: 'priority: ', uppercase: true };
  }
}

@Module({ providers: [FormatterSettings], exports: [FormatterSettings] })
class FormatterSettingsModule {}

@Controller('extensibility/config/priority')
class PriorityFormatterController {
  constructor(private readonly formatter: FormatterService) {}
  @Get()
  format(@Query('message') message: unknown) {
    return this.formatter.format(requiredText(message, 'message'));
  }
}

@Module({
  imports: [
    FormatterModule.registerAsync({
      imports: [FormatterSettingsModule],
      inject: [FormatterSettings],
      useFactory: async (settings: FormatterSettings) =>
        Promise.resolve(settings.getOptions()),
    }),
  ],
  controllers: [PriorityFormatterController],
})
class PriorityFormatterModule {}

@Module({ imports: [PlainFormatterModule, PriorityFormatterModule] })
export class DynamicConfigModule {}
