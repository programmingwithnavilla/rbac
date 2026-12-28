import { Reflector } from '@nestjs/core';

export const ROLE_PERMISSIONS = Symbol('ROLE_PERMISSIONS');
export type RolePermissions = ReadonlyMap<string, readonly string[]>;

export interface Principal {
  readonly id: string;
  readonly roles: readonly string[];
}

export const RequirePermissions =
  Reflector.createDecorator<readonly string[]>();

export const demoRolePermissions: RolePermissions = new Map([
  ['viewer', ['document:read']],
  ['editor', ['document:read', 'document:write']],
  ['admin', ['document:read', 'document:write', 'document:delete']],
]);
