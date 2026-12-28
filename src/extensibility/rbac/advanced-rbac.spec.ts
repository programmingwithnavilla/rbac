import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthorizedDocuments } from './authorized-documents.service';
import { DocumentAccessService } from './document-access.service';
import {
  DocumentPolicy,
  DocumentPolicyContext,
  PolicyEffect,
} from './document.contract';
import { MemoryDocumentRepository } from './document.repository';
import { PermissionService } from './permission.service';
import { demoRolePermissions, Principal, RolePermissions } from './permissions';
import { RbacModule } from './rbac.module';

const editor: Principal = {
  id: 'editor-1',
  roles: ['editor'],
  tenantId: 'tenant-a',
};
const admin: Principal = {
  id: 'admin-1',
  roles: ['admin'],
  tenantId: 'tenant-a',
};
const viewer: Principal = {
  id: 'viewer-1',
  roles: ['viewer'],
  tenantId: 'tenant-a',
};

@Injectable()
class CollaborationPolicy implements DocumentPolicy {
  readonly name = 'collaboration';

  evaluate(context: DocumentPolicyContext): PolicyEffect {
    return context.action === 'write' ? 'allow' : 'abstain';
  }
}

@Injectable()
class BrokenPolicy implements DocumentPolicy {
  readonly name = 'broken';
  evaluate(): PolicyEffect {
    throw new Error('private data');
  }
}

describe('Hierarchical role and resource authorization', () => {
  it('resolves inherited permissions and makes explicit denies win over any grant', () => {
    const roles = new PermissionService(demoRolePermissions);
    expect(
      roles.allows(admin, [
        'document:read',
        'document:write',
        'document:delete',
      ]),
    ).toBe(true);
    expect(
      roles.decide({ ...admin, roles: ['admin', 'suspended'] }, [
        'document:read',
      ]),
    ).toEqual({ allowed: false, reason: 'EXPLICIT_DENY' });
    expect(
      roles.decide({ ...admin, roles: ['admin', 'unknown'] }, [
        'document:read',
      ]),
    ).toEqual({ allowed: false, reason: 'UNKNOWN_ROLE' });
  });

  it('rejects invalid role graphs before serving traffic', () => {
    const cyclic: RolePermissions = new Map([
      ['a', { grants: [], inherits: ['b'] }],
      ['b', { grants: [], inherits: ['a'] }],
    ]);
    expect(() => new PermissionService(cyclic)).toThrow(
      'Role inheritance cycle',
    );
    expect(
      () =>
        new PermissionService(
          new Map([['a', { grants: [], inherits: ['missing'] }]]),
        ),
    ).toThrow('Unknown inherited role');
  });

  it('enforces tenant boundaries, ownership, explicit denies, locked documents and optimistic versions', async () => {
    const app = await Test.createTestingModule({
      imports: [RbacModule.register()],
    }).compile();
    try {
      const docs = app.get(AuthorizedDocuments);
      expect(docs.read(viewer, 'own')).toEqual({
        id: 'own',
        title: 'own',
        version: 1,
        locked: false,
      });
      expect(() => docs.read(admin, 'foreign')).toThrow(NotFoundException);
      expect(() => docs.read(admin, 'missing')).toThrow(NotFoundException);
      expect(() => docs.rename(viewer, 'own', 'bad', 1)).toThrow(
        ForbiddenException,
      );
      expect(() => docs.rename(editor, 'team', 'bad', 1)).toThrow(
        ForbiddenException,
      );
      expect(() => docs.rename(admin, 'locked', 'bad', 1)).toThrow(
        ForbiddenException,
      );
      expect(() =>
        docs.read({ ...editor, roles: ['editor', 'suspended'] }, 'own'),
      ).toThrow(ForbiddenException);
      expect(docs.rename(editor, 'own', 'changed', 1)).toEqual({
        id: 'own',
        title: 'changed',
        version: 2,
        locked: false,
      });
      expect(() => docs.rename(editor, 'own', 'stale', 1)).toThrow(
        ConflictException,
      );
      expect(docs.rename(admin, 'team', 'managed', 1).title).toBe('managed');
      expect(docs.remove(admin, 'team', 2)).toEqual({ removed: true });
      expect(() => docs.read(admin, 'team')).toThrow(NotFoundException);
    } finally {
      await app.close();
    }
  });

  it('adds a policy without changing the engine; grants cannot override tenant/role/lock boundaries', async () => {
    const app = await Test.createTestingModule({
      imports: [
        RbacModule.register(demoRolePermissions, [CollaborationPolicy]),
      ],
    }).compile();
    try {
      const docs = app.get(AuthorizedDocuments);
      expect(docs.rename(editor, 'team', 'collaboration', 1).version).toBe(2);
      expect(() => docs.rename(editor, 'foreign', 'bad', 1)).toThrow(
        NotFoundException,
      );
      expect(() => docs.rename(viewer, 'own', 'bad', 1)).toThrow(
        ForbiddenException,
      );
      expect(() => docs.rename(editor, 'locked', 'bad', 1)).toThrow(
        ForbiddenException,
      );
    } finally {
      await app.close();
    }
  });

  it('fails closed on a policy exception and does not expose the cause', async () => {
    const app = await Test.createTestingModule({
      imports: [RbacModule.register(demoRolePermissions, [BrokenPolicy])],
    }).compile();
    try {
      const document = app.get(MemoryDocumentRepository).find('own');
      if (!document) throw new Error('Missing fixture');
      expect(
        app
          .get(DocumentAccessService)
          .decide({ principal: editor, document, action: 'read' }),
      ).toEqual({
        allowed: false,
        reason: 'POLICY_ERROR',
        policy: 'broken',
      });
      expect(() => app.get(AuthorizedDocuments).read(editor, 'own')).toThrow(
        ForbiddenException,
      );
    } finally {
      await app.close();
    }
  });
});
