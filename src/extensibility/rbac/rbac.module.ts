import { DynamicModule, Module, Type } from '@nestjs/common';
import { AdvancedRbacController } from './advanced-rbac.controller';
import { AuthorizedDocuments } from './authorized-documents.service';
import { DocumentAccessService } from './document-access.service';
import {
  DOCUMENT_POLICIES,
  DOCUMENT_REPOSITORY,
  DocumentPolicy,
} from './document.contract';
import {
  LockedDocument,
  OwnerOrManager,
  ReadDocument,
} from './document.policies';
import { MemoryDocumentRepository } from './document.repository';
import { PermissionService } from './permission.service';
import {
  demoRolePermissions,
  ROLE_PERMISSIONS,
  RolePermissions,
} from './permissions';
import { RbacController } from './rbac.controller';
import { DemoAuthGuard, PermissionGuard } from './rbac.guards';

@Module({
  controllers: [RbacController, AdvancedRbacController],
  providers: [
    PermissionService,
    DemoAuthGuard,
    PermissionGuard,
    DocumentAccessService,
    AuthorizedDocuments,
    MemoryDocumentRepository,
    { provide: DOCUMENT_REPOSITORY, useExisting: MemoryDocumentRepository },
  ],
  exports: [
    PermissionService,
    PermissionGuard,
    DocumentAccessService,
    AuthorizedDocuments,
  ],
})
export class RbacModule {
  static register(
    roles: RolePermissions = demoRolePermissions,
    extraPolicies: Type<DocumentPolicy>[] = [],
  ): DynamicModule {
    const policies = [
      ReadDocument,
      OwnerOrManager,
      LockedDocument,
      ...extraPolicies,
    ];
    return {
      module: RbacModule,
      providers: [
        { provide: ROLE_PERMISSIONS, useValue: roles },
        ...policies,
        {
          provide: DOCUMENT_POLICIES,
          inject: policies,
          useFactory: (...registered: DocumentPolicy[]) => registered,
        },
      ],
    };
  }
}
