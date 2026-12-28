import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { requiredText } from '../input';
import { PluginRegistry } from './plugin-registry.service';

@Controller('extensibility/plugins')
export class PluginsController {
  constructor(private readonly plugins: PluginRegistry) {}

  @Get()
  list() {
    return this.plugins.list();
  }

  @Post(':name')
  execute(@Param('name') name: string, @Body('input') input: unknown) {
    return this.plugins.execute(name, requiredText(input, 'input'));
  }
}
