import { randomUUID } from 'node:crypto';
import {
  CrudError,
  CrudRepository,
  CrudResource,
  EntityRecord,
  MutationResult,
  PageRequest,
} from './crud.contract';

/** HTTP-agnostic application service. All resources share this implementation. */
export class CrudService<T extends object> {
  constructor(
    private readonly resource: CrudResource<T>,
    private readonly repository: CrudRepository<T>,
  ) {}

  async create(input: unknown): Promise<EntityRecord<T>> {
    const data = this.resource.parseCreate(input);
    const now = new Date().toISOString();
    return this.repository.insert({
      id: randomUUID(),
      version: 1,
      createdAt: now,
      updatedAt: now,
      data,
    });
  }

  async list(page: PageRequest) {
    if (
      !Number.isSafeInteger(page.offset) ||
      page.offset < 0 ||
      page.offset > 1000000 ||
      !Number.isSafeInteger(page.limit) ||
      page.limit < 1 ||
      page.limit > 100
    ) {
      throw new CrudError(
        'INVALID_INPUT',
        'Invalid pagination: offset 0..1000000, limit 1..100',
      );
    }
    return this.repository.list(page);
  }

  async find(id: string): Promise<EntityRecord<T>> {
    const record = await this.repository.find(id);
    if (!record) throw new CrudError('NOT_FOUND', 'Record not found');
    return record;
  }

  async patch(
    id: string,
    expectedVersion: number,
    input: unknown,
  ): Promise<EntityRecord<T>> {
    this.validateVersion(expectedVersion);
    const current = await this.find(id);
    if (current.version !== expectedVersion)
      throw new CrudError('STALE_VERSION', 'Record has changed');

    const data = this.resource.applyPatch(current.data, input);

    // find() is only a snapshot for validation. The repository must still
    // enforce CAS, because concurrent writers may have passed the same check.
    return this.unwrap(
      await this.repository.replace(
        id,
        expectedVersion,
        data,
        new Date().toISOString(),
      ),
    );
  }

  async remove(id: string, expectedVersion: number): Promise<void> {
    this.validateVersion(expectedVersion);
    this.unwrap(await this.repository.remove(id, expectedVersion));
  }

  private validateVersion(version: number) {
    if (!Number.isSafeInteger(version) || version < 1) {
      throw new CrudError(
        'INVALID_INPUT',
        'Expected a positive record version',
      );
    }
  }

  private unwrap(result: MutationResult<T>): EntityRecord<T> {
    switch (result.kind) {
      case 'ok':
        return result.record;
      case 'missing':
        throw new CrudError('NOT_FOUND', 'Record not found');
      case 'stale':
        throw new CrudError('STALE_VERSION', 'Record has changed');
    }
  }
}
