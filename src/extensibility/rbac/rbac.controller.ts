import { Controller, Delete, Get, Post, UseGuards } from '@nestjs/common';
import { RequirePermissions } from './permissions';
import { DemoAuthGuard, PermissionGuard } from './rbac.guards';

@Controller('extensibility/rbac/documents')
@UseGuards(DemoAuthGuard, PermissionGuard)
@RequirePermissions(['document:read'])
export class RbacController {
  @Get()
  read() {
    return { action: 'read', demo: true };
  }

  @Post()
  @RequirePermissions(['document:write'])
  write() {
    return { action: 'write', demo: true };
  }

  @Delete()
  @RequirePermissions(['document:delete'])
  remove() {
    return { action: 'delete', demo: true };
  }
}
