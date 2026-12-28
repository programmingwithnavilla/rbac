import { Inject, Injectable, NotFoundException } from '@nestjs/common';

export const STORE_OPTIONS = Symbol('STORE_OPTIONS');
export interface StoreOptions {
  namespace: string;
}

export interface StoredRecord {
  id: string;
  value: string;
}

export function repositoryToken(name: string) {
  return `LAB_REPOSITORY:${name}`;
}

export function InjectRepository(name: string) {
  return Inject(repositoryToken(name));
}

export class MemoryRepository {
  constructor(
    readonly namespace: string,
    readonly collection: string,
    private readonly records: Map<string, StoredRecord>,
  ) {}

  put(id: string, value: string) {
    const record = { id, value };
    this.records.set(id, record);
    return { ...record };
  }

  get(id: string) {
    const record = this.records.get(id);
    if (!record) throw new NotFoundException('Record not found');
    return { ...record };
  }
}

@Injectable()
export class StoreEngine {
  private readonly collections = new Map<string, Map<string, StoredRecord>>();

  constructor(@Inject(STORE_OPTIONS) private readonly options: StoreOptions) {}

  repository(name: string) {
    let records = this.collections.get(name);
    if (!records) {
      records = new Map();
      this.collections.set(name, records);
    }
    return new MemoryRepository(this.options.namespace, name, records);
  }
}
