import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DOCUMENT_REPOSITORY,
  type Document,
  type DocumentAction,
  type DocumentRepository,
} from './document.contract';
import { DocumentAccessService } from './document-access.service';
import { Principal } from './permissions';

@Injectable()
export class AuthorizedDocuments {
  constructor(
    @Inject(DOCUMENT_REPOSITORY)
    private readonly repository: DocumentRepository,
    private readonly policies: DocumentAccessService,
  ) {}

  read(principal: Principal, id: string) {
    return this.view(this.authorize(principal, id, 'read'));
  }

  rename(
    principal: Principal,
    id: string,
    title: string,
    expectedVersion: number,
  ) {
    this.authorize(principal, id, 'write');
    const updated = this.repository.updateTitle(id, expectedVersion, title);
    if (!updated) throw new ConflictException('Document has changed');
    return this.view(updated);
  }

  remove(principal: Principal, id: string, expectedVersion: number) {
    this.authorize(principal, id, 'delete');
    if (!this.repository.remove(id, expectedVersion))
      throw new ConflictException('Document has changed');
    return { removed: true };
  }

  private authorize(
    principal: Principal,
    id: string,
    action: DocumentAction,
  ): Document {
    const document = this.repository.find(id);
    // Return the same status on missing and cross-tenant resources to avoid enumeration.
    if (
      !document ||
      !principal.tenantId ||
      document.tenantId !== principal.tenantId
    )
      throw new NotFoundException('Document not found');
    if (!this.policies.decide({ principal, action, document }).allowed)
      throw new ForbiddenException('Document access denied');
    return document;
  }

  private view(document: Document) {
    return {
      id: document.id,
      title: document.title,
      version: document.version,
      locked: document.locked,
    };
  }
}
