import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { PermissionService } from './permission.service';
import { Principal, RequirePermissions } from './permissions';

interface DemoRequest extends Request {
  principal?: Principal;
}

// Deliberately limited to demo routes. These are public, fake credentials.
const DEMO_PRINCIPALS: ReadonlyMap<string, Principal> = new Map([
  [
    'Bearer demo-viewer',
    { id: 'viewer-1', roles: ['viewer'], tenantId: 'tenant-a' },
  ],
  [
    'Bearer demo-editor',
    { id: 'editor-1', roles: ['editor'], tenantId: 'tenant-a' },
  ],
  [
    'Bearer demo-admin',
    { id: 'admin-1', roles: ['admin'], tenantId: 'tenant-a' },
  ],
  [
    'Bearer demo-other-tenant',
    { id: 'editor-2', roles: ['editor'], tenantId: 'tenant-b' },
  ],
  [
    'Bearer demo-suspended',
    { id: 'editor-1', roles: ['editor', 'suspended'], tenantId: 'tenant-a' },
  ],
]);

@Injectable()
export class DemoAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<DemoRequest>();
    const principal = DEMO_PRINCIPALS.get(request.headers.authorization ?? '');
    if (!principal) throw new UnauthorizedException('Demo credential required');
    request.principal = principal;
    return true;
  }
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionService,
  ) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<DemoRequest>();
    if (!request.principal) throw new UnauthorizedException();
    const required =
      this.reflector.getAllAndMerge(RequirePermissions, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    return this.permissions.allows(request.principal, required);
  }
}

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal => {
    const principal = context
      .switchToHttp()
      .getRequest<DemoRequest>().principal;
    if (!principal) throw new UnauthorizedException();
    return principal;
  },
);
