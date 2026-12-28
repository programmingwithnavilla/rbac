import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { boundedInteger, requiredText } from '../input';
import { AuthorizedDocuments } from './authorized-documents.service';
import type { Principal } from './permissions';
import { CurrentPrincipal, DemoAuthGuard } from './rbac.guards';

@Controller('extensibility/advanced/documents')
@UseGuards(DemoAuthGuard)
export class AdvancedRbacController {
  constructor(private readonly documents: AuthorizedDocuments) {}

  @Get(':id')
  read(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.documents.read(principal, id);
  }

  @Patch(':id')
  rename(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body('title') title: unknown,
    @Body('expectedVersion') version: unknown,
  ) {
    return this.documents.rename(
      principal,
      id,
      requiredText(title, 'title'),
      boundedInteger(version, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    );
  }

  @Delete(':id')
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body('expectedVersion') version: unknown,
  ) {
    return this.documents.remove(
      principal,
      id,
      boundedInteger(version, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    );
  }
}
