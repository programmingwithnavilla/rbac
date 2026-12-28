import { Injectable } from '@nestjs/common';
import {
  DocumentPolicy,
  DocumentPolicyContext,
  PolicyEffect,
} from './document.contract';
import { PermissionService } from './permission.service';

@Injectable()
export class ReadDocument implements DocumentPolicy {
  readonly name = 'read-document';

  evaluate(context: DocumentPolicyContext): PolicyEffect {
    return context.action === 'read' ? 'allow' : 'abstain';
  }
}

@Injectable()
export class OwnerOrManager implements DocumentPolicy {
  readonly name = 'owner-or-manager';

  constructor(private readonly permissions: PermissionService) {}

  evaluate(context: DocumentPolicyContext): PolicyEffect {
    if (context.action === 'read') return 'abstain';
    return context.principal.id === context.document.ownerId ||
      this.permissions.allows(context.principal, ['document:manage'])
      ? 'allow'
      : 'abstain';
  }
}

@Injectable()
export class LockedDocument implements DocumentPolicy {
  readonly name = 'locked-document';

  evaluate(context: DocumentPolicyContext): PolicyEffect {
    return context.action !== 'read' && context.document.locked
      ? 'deny'
      : 'abstain';
  }
}
