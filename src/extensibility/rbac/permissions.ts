import { Reflector } from '@nestjs/core';

export const ROLE_PERMISSIONS = Symbol('ROLE_PERMISSIONS');

export interface RoleDefinition {
  readonly grants: readonly string[];
  readonly denies?: readonly string[];
  readonly inherits?: readonly string[];
}

/** Existing array-style definitions remain valid for the introductory example. */
export type RolePermissions = ReadonlyMap<
  string,
  readonly string[] | RoleDefinition
>;

export interface Principal {
  readonly id: string;
  readonly roles: readonly string[];
  readonly tenantId?: string;
}

export const RequirePermissions =
  Reflector.createDecorator<readonly string[]>();

export const demoRolePermissions: RolePermissions = new Map<
  string,
  RoleDefinition
>([
  ['viewer', { grants: ['document:read'] }],
  ['editor', { inherits: ['viewer'], grants: ['document:write'] }],
  [
    'admin',
    { inherits: ['editor'], grants: ['document:delete', 'document:manage'] },
  ],
  [
    'suspended',
    {
      grants: [],
      denies: [
        'document:read',
        'document:write',
        'document:delete',
        'document:manage',
      ],
    },
  ],
]);
