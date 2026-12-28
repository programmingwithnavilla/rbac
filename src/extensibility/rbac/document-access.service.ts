import { Inject, Injectable } from '@nestjs/common';
import {
  DOCUMENT_POLICIES,
  type DocumentDecision,
  type DocumentPolicy,
  type DocumentPolicyContext,
} from './document.contract';
import { PermissionService } from './permission.service';

@Injectable()
export class DocumentAccessService {
  constructor(
    private readonly permissions: PermissionService,
    @Inject(DOCUMENT_POLICIES)
    private readonly policies: readonly DocumentPolicy[],
  ) {
    if (
      new Set(policies.map((policy) => policy.name)).size !== policies.length
    ) {
      throw new Error('Duplicate document policy');
    }
  }

  decide(context: DocumentPolicyContext): DocumentDecision {
    // These are mandatory boundaries; a third-party policy cannot bypass them.
    if (
      !context.principal.tenantId ||
      context.principal.tenantId !== context.document.tenantId
    ) {
      return { allowed: false, reason: 'TENANT_MISMATCH' };
    }
    if (
      !this.permissions.allows(context.principal, [
        `document:${context.action}`,
      ])
    ) {
      return { allowed: false, reason: 'ROLE_DENIED' };
    }

    let grantedBy: string | undefined;
    // Deny overrides allow regardless of registration order. Unknown policy errors fail closed.
    for (const policy of this.policies) {
      try {
        const effect = policy.evaluate(context);
        if (effect === 'deny')
          return {
            allowed: false,
            reason: 'POLICY_DENIED',
            policy: policy.name,
          };
        if (effect === 'allow') grantedBy ??= policy.name;
        else if (effect !== 'abstain')
          return {
            allowed: false,
            reason: 'POLICY_ERROR',
            policy: policy.name,
          };
      } catch {
        return { allowed: false, reason: 'POLICY_ERROR', policy: policy.name };
      }
    }
    return grantedBy
      ? { allowed: true, policy: grantedBy }
      : { allowed: false, reason: 'NO_POLICY_ALLOWED' };
  }
}
