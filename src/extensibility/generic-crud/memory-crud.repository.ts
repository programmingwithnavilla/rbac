import {
  CrudError,
  CrudRepository,
  EntityRecord,
  MutationResult,
  Page,
  PageRequest,
} from './crud.contract';

/** Isolated per-resource adapter. Never return mutable references to stored data. */
export class MemoryCrudRepository<
  T extends object,
> implements CrudRepository<T> {
  private readonly rows = new Map<string, EntityRecord<T>>();

  insert(record: EntityRecord<T>): EntityRecord<T> {
    if (this.rows.has(record.id))
      throw new CrudError('DUPLICATE_ID', 'Record already exists');
    const stored = structuredClone(record);
    this.rows.set(stored.id, stored);
    return structuredClone(stored);
  }

  find(id: string): EntityRecord<T> | undefined {
    const row = this.rows.get(id);
    return row && structuredClone(row);
  }

  list({ offset, limit }: PageRequest): Page<T> {
    const rows = [...this.rows.values()];
    return {
      offset,
      limit,
      total: rows.length,
      items: rows
        .slice(offset, offset + limit)
        .map((row) => structuredClone(row)),
    };
  }

  replace(
    id: string,
    expectedVersion: number,
    data: T,
    updatedAt: string,
  ): MutationResult<T> {
    const current = this.rows.get(id);
    if (!current) return { kind: 'missing' };
    if (current.version !== expectedVersion) return { kind: 'stale' };

    // No await between compare and set: atomic in this single-process adapter.
    const next = structuredClone({
      ...current,
      data,
      version: current.version + 1,
      updatedAt,
    });
    this.rows.set(id, next);
    return { kind: 'ok', record: structuredClone(next) };
  }

  remove(id: string, expectedVersion: number): MutationResult<T> {
    const current = this.rows.get(id);
    if (!current) return { kind: 'missing' };
    if (current.version !== expectedVersion) return { kind: 'stale' };
    this.rows.delete(id);
    return { kind: 'ok', record: structuredClone(current) };
  }
}
