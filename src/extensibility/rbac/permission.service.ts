import { Inject, Injectable } from '@nestjs/common';
import {
  Principal,
  ROLE_PERMISSIONS,
  type RoleDefinition,
  type RolePermissions,
} from './permissions';

interface CompiledRole {
  grants: ReadonlySet<string>;
  denies: ReadonlySet<string>;
}

export type PermissionDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason:
        'NO_POLICY' | 'UNKNOWN_ROLE' | 'EXPLICIT_DENY' | 'MISSING_PERMISSION';
    };

function isLegacyRole(
  definition: readonly string[] | RoleDefinition,
): definition is readonly string[] {
  return Array.isArray(definition);
}

/** Compiles role inheritance once. Permissions are a snapshot of startup configuration. */
@Injectable()
export class PermissionService {
  private readonly compiled = new Map<string, CompiledRole>();

  constructor(@Inject(ROLE_PERMISSIONS) roles: RolePermissions) {
    const visiting = new Set<string>();

    const resolve = (name: string, path: readonly string[]): CompiledRole => {
      const known = this.compiled.get(name);
      if (known) return known;
      if (visiting.has(name))
        throw new Error(
          `Role inheritance cycle: ${[...path, name].join(' -> ')}`,
        );
      const source = roles.get(name);
      if (!source) throw new Error(`Unknown inherited role: ${name}`);

      visiting.add(name);
      const role: RoleDefinition = isLegacyRole(source)
        ? { grants: source }
        : source;
      const grants = new Set(role.grants);
      const denies = new Set(role.denies ?? []);
      for (const inherited of role.inherits ?? []) {
        const parent = resolve(inherited, [...path, name]);
        for (const permission of parent.grants) grants.add(permission);
        for (const permission of parent.denies) denies.add(permission);
      }
      const compiled = { grants, denies };
      this.compiled.set(name, compiled);
      visiting.delete(name);
      return compiled;
    };

    for (const name of roles.keys()) resolve(name, []);
  }

  decide(
    principal: Principal,
    required: readonly string[],
  ): PermissionDecision {
    if (!required.length) return { allowed: false, reason: 'NO_POLICY' };
    const grants = new Set<string>();
    const denies = new Set<string>();
    for (const name of principal.roles) {
      const role = this.compiled.get(name);
      if (!role) return { allowed: false, reason: 'UNKNOWN_ROLE' };
      for (const permission of role.grants) grants.add(permission);
      for (const permission of role.denies) denies.add(permission);
    }
    if (required.some((permission) => denies.has(permission)))
      return { allowed: false, reason: 'EXPLICIT_DENY' };
    if (!required.every((permission) => grants.has(permission)))
      return { allowed: false, reason: 'MISSING_PERMISSION' };
    return { allowed: true };
  }

  allows(principal: Principal, required: readonly string[]): boolean {
    return this.decide(principal, required).allowed;
  }
}
