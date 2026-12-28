import { Principal } from './permissions';

export const DOCUMENT_REPOSITORY = Symbol('DOCUMENT_REPOSITORY');
export const DOCUMENT_POLICIES = Symbol('DOCUMENT_POLICIES');

export type DocumentAction = 'read' | 'write' | 'delete';

export interface Document {
  readonly id: string;
  readonly tenantId: string;
  readonly ownerId: string;
  readonly title: string;
  readonly locked: boolean;
  readonly version: number;
}

export interface DocumentRepository {
  find(id: string): Document | undefined;
  updateTitle(
    id: string,
    expectedVersion: number,
    title: string,
  ): Document | undefined;
  remove(id: string, expectedVersion: number): boolean;
}

export interface DocumentPolicyContext {
  readonly principal: Principal;
  readonly document: Document;
  readonly action: DocumentAction;
}

export type PolicyEffect = 'allow' | 'deny' | 'abstain';

/** Policies are pure synchronous decisions over a domain snapshot. */
export interface DocumentPolicy {
  readonly name: string;
  evaluate(context: DocumentPolicyContext): PolicyEffect;
}

export type DocumentDecision =
  | { allowed: true; policy: string }
  | {
      allowed: false;
      reason:
        | 'TENANT_MISMATCH'
        | 'ROLE_DENIED'
        | 'POLICY_DENIED'
        | 'POLICY_ERROR'
        | 'NO_POLICY_ALLOWED';
      policy?: string;
    };
