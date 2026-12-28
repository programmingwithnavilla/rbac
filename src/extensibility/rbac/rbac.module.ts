import { DynamicModule, Module } from '@nestjs/common';
import { PermissionService } from './permission.service';
import {
  demoRolePermissions,
  ROLE_PERMISSIONS,
  RolePermissions,
} from './permissions';
import { RbacController } from './rbac.controller';
import { DemoAuthGuard, PermissionGuard } from './rbac.guards';

@Module({
  controllers: [RbacController],
  providers: [PermissionService, DemoAuthGuard, PermissionGuard],
  exports: [PermissionService, PermissionGuard],
})
export class RbacModule {
  static register(roles: RolePermissions = demoRolePermissions): DynamicModule {
    return {
      module: RbacModule,
      providers: [{ provide: ROLE_PERMISSIONS, useValue: roles }],
    };
  }
}
