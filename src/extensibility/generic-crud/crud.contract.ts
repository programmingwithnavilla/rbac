export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export interface Field<T extends JsonValue> {
  parse(value: unknown, name: string): T;
}

export type FieldMap = Readonly<Record<string, Field<JsonValue>>>;
export type FieldsOf<S extends FieldMap> = {
  -readonly [K in keyof S]: ReturnType<S[K]['parse']>;
};

export interface CrudResource<T extends object> {
  readonly name: string;
  parseCreate(input: unknown): T;
  applyPatch(current: Readonly<T>, input: unknown): T;
}

export type ResourceFields<R> = R extends CrudResource<infer T> ? T : never;

/** Domain fields are deliberately separate from server-managed metadata. */
export interface EntityRecord<T extends object> {
  readonly id: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: T;
}

export interface PageRequest {
  readonly offset: number;
  readonly limit: number;
}

export interface Page<T extends object> extends PageRequest {
  readonly total: number;
  readonly items: readonly EntityRecord<T>[];
}

export type MutationResult<T extends object> =
  | { kind: 'ok'; record: EntityRecord<T> }
  | { kind: 'missing' }
  | { kind: 'stale' };

type Awaitable<T> = T | Promise<T>;

/**
 * replace() and remove() MUST compare the version and mutate atomically.
 * Real database adapters implement a conditional update/delete in storage.
 */
export interface CrudRepository<T extends object> {
  insert(record: EntityRecord<T>): Awaitable<EntityRecord<T>>;
  find(id: string): Awaitable<EntityRecord<T> | undefined>;
  list(page: PageRequest): Awaitable<Page<T>>;
  replace(
    id: string,
    expectedVersion: number,
    data: T,
    updatedAt: string,
  ): Awaitable<MutationResult<T>>;
  remove(id: string, expectedVersion: number): Awaitable<MutationResult<T>>;
}

export type CrudErrorCode =
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'PRECONDITION_REQUIRED'
  | 'STALE_VERSION'
  | 'DUPLICATE_ID';

export class CrudError extends Error {
  constructor(
    readonly code: CrudErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CrudError';
  }
}
