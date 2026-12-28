import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseFilters,
} from '@nestjs/common';
import { requiredText } from '../input';
import { RuntimePluginHost } from './runtime-plugin-host.service';
import { RuntimePluginErrorFilter } from './runtime-plugin-host.filter';
import { ReportInput } from './runtime-plugin.contract';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseReport(body: unknown): ReportInput {
  if (
    !isRecord(body) ||
    !Array.isArray(body.entries) ||
    body.entries.length > 50
  ) {
    throw new BadRequestException('Expected an object with up to 50 entries');
  }

  const entries = (body.entries as unknown[]).map((entry, index) => {
    if (!isRecord(entry)) {
      throw new BadRequestException(`entries[${index}] must be an object`);
    }
    return Object.freeze({
      label: requiredText(entry.label, `entries[${index}].label`, 80),
      value: requiredText(entry.value, `entries[${index}].value`, 200),
    });
  });
  return Object.freeze({
    title: requiredText(body.title, 'title', 120),
    entries: Object.freeze(entries),
  });
}

@Controller('extensibility/runtime-plugins')
@UseFilters(RuntimePluginErrorFilter)
export class RuntimePluginHostController {
  constructor(private readonly host: RuntimePluginHost) {}

  @Get()
  list() {
    return this.host.list();
  }

  @Get(':id')
  status(@Param('id') id: string) {
    return this.host.status(id);
  }

  @Post(':id/enable')
  @HttpCode(HttpStatus.OK)
  enable(@Param('id') id: string) {
    return this.host.enable(id);
  }

  @Post(':id/disable')
  @HttpCode(HttpStatus.OK)
  disable(@Param('id') id: string) {
    return this.host.disable(id);
  }

  @Post(':id/render')
  @HttpCode(HttpStatus.OK)
  render(@Param('id') id: string, @Body() body: unknown) {
    return this.host.render(id, parseReport(body));
  }
}
