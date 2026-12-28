import { Controller, Get, Query } from '@nestjs/common';
import { createIdentifierPipe } from './identifier.pipe';

const SlugPipe = createIdentifierPipe({ separator: '-', maxLength: 60 });
const KeyPipe = createIdentifierPipe({ separator: '_', maxLength: 20 });

@Controller('extensibility/pipes')
export class PipesController {
  @Get('slug')
  slug(@Query('name', SlugPipe) identifier: string) {
    return { identifier };
  }

  @Get('key')
  key(@Query('name', KeyPipe) identifier: string) {
    return { identifier };
  }
}
