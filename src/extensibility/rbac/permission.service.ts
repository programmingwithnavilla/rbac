import { Inject, Injectable } from '@nestjs/common';
import {
  Principal,
  ROLE_PERMISSIONS,
  type RolePermissions,
} from './permissions';

@Injectable()
export class PermissionService {
  constructor(
    @Inject(ROLE_PERMISSIONS) private readonly roles: RolePermissions,
  ) {}

  allows(principal: Principal, required: readonly string[]): boolean {
    const granted = new Set(
      principal.roles.flatMap((role) => this.roles.get(role) ?? []),
    );
    // Fail closed on missing policy or unrecognized role.
    return (
      required.length > 0 &&
      required.every((permission) => granted.has(permission))
    );
  }
}
