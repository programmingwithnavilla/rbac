import { Injectable } from '@nestjs/common';
import { Document, DocumentRepository } from './document.contract';

function document(
  id: string,
  tenantId: string,
  ownerId: string,
  locked = false,
): Document {
  return Object.freeze({
    id,
    tenantId,
    ownerId,
    title: id,
    locked,
    version: 1,
  });
}

@Injectable()
export class MemoryDocumentRepository implements DocumentRepository {
  private readonly documents = new Map([
    ['own', document('own', 'tenant-a', 'editor-1')],
    ['team', document('team', 'tenant-a', 'admin-1')],
    ['locked', document('locked', 'tenant-a', 'editor-1', true)],
    ['foreign', document('foreign', 'tenant-b', 'editor-2')],
  ]);

  find(id: string) {
    return this.documents.get(id);
  }

  updateTitle(id: string, expectedVersion: number, title: string) {
    const current = this.documents.get(id);
    if (!current || current.version !== expectedVersion) return undefined;
    const updated = Object.freeze({
      ...current,
      title,
      version: current.version + 1,
    });
    this.documents.set(id, updated);
    return updated;
  }

  remove(id: string, expectedVersion: number) {
    if (this.documents.get(id)?.version !== expectedVersion) return false;
    return this.documents.delete(id);
  }
}
