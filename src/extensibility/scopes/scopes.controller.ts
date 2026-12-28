import { Controller, Get } from '@nestjs/common';
import { ScopeService } from './scope.service';

@Controller('extensibility/scopes')
export class ScopesController {
  constructor(private readonly scopes: ScopeService) {}

  @Get()
  inspect() {
    return this.scopes.inspect();
  }
}
