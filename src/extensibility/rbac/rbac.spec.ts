import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacController } from './rbac.controller';
import { PermissionGuard } from './rbac.guards';
import { Test } from '@nestjs/testing';
import { PermissionService } from './permission.service';
import { demoRolePermissions } from './permissions';
import { RbacModule } from './rbac.module';

describe('RBAC permission policies', () => {
  it('extends roles/permissions without changing guards or evaluator', async () => {
    const roles = new Map(demoRolePermissions);
    roles.set('reviewer', ['document:review']);
    const module = await Test.createTestingModule({
      imports: [RbacModule.register(roles)],
    }).compile();
    const permissions = module.get(PermissionService);
    const reviewer = { id: 'test', roles: ['reviewer', 'viewer'] };
    expect(
      permissions.allows(reviewer, ['document:read', 'document:review']),
    ).toBe(true);
    expect(permissions.allows(reviewer, ['document:delete'])).toBe(false);
    expect(permissions.allows(reviewer, [])).toBe(false);
    expect(
      permissions.allows({ id: 'unknown', roles: ['missing'] }, [
        'document:read',
      ]),
    ).toBe(false);
    await module.close();
  });
});

describe('Permission guard metadata', () => {
  it('combines controller and route policies and rejects missing identity', () => {
    const roles = new Map(demoRolePermissions);
    roles.set('write-only', ['document:write']);
    const permissions = new PermissionService(roles);
    const guard = new PermissionGuard(new Reflector(), permissions);
    const context = (roles?: string[]) =>
      ({
        // eslint-disable-next-line @typescript-eslint/unbound-method -- Reflector needs the original method metadata.
        getHandler: () => RbacController.prototype.write,
        getClass: () => RbacController,
        switchToHttp: () => ({
          getRequest: () => (roles ? { principal: { id: 'demo', roles } } : {}),
        }),
      }) as unknown as ExecutionContext;
    expect(guard.canActivate(context(['editor']))).toBe(true);
    expect(guard.canActivate(context(['viewer']))).toBe(false);
    expect(guard.canActivate(context(['write-only']))).toBe(false);
    expect(() => guard.canActivate(context())).toThrow(UnauthorizedException);
  });
});
