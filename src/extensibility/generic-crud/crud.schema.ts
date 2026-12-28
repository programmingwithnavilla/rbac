import {
  CrudError,
  CrudResource,
  Field,
  FieldMap,
  FieldsOf,
} from './crud.contract';

const RESERVED_FIELDS = new Set([
  'id',
  'version',
  'createdAt',
  'updatedAt',
  '__proto__',
  'constructor',
  'prototype',
]);

function invalid(message: string): never {
  throw new CrudError('INVALID_INPUT', message);
}

function asRecord(input: unknown): Record<string, unknown> {
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input) ||
    ![Object.prototype, null].includes(
      Object.getPrototypeOf(input) as object | null,
    )
  ) {
    return invalid('Expected a JSON object');
  }
  return input as Record<string, unknown>;
}

export function textField(maxLength: number): Field<string> {
  if (!Number.isSafeInteger(maxLength) || maxLength < 1) {
    throw new Error('maxLength must be a positive integer');
  }
  return {
    parse(value, name) {
      if (
        typeof value !== 'string' ||
        !value.trim() ||
        value.trim().length > maxLength
      ) {
        return invalid(
          `${name} must be a non-empty string (max ${maxLength} characters)`,
        );
      }
      return value.trim();
    },
  };
}

export function integerField(min: number, max: number): Field<number> {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
    throw new Error('Invalid integer field bounds');
  }
  return {
    parse(value, name) {
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
      ) {
        return invalid(`${name} must be an integer between ${min} and ${max}`);
      }
      return value;
    },
  };
}

export function booleanField(): Field<boolean> {
  return {
    parse(value, name) {
      if (typeof value !== 'boolean')
        return invalid(`${name} must be a boolean`);
      return value;
    },
  };
}

export function enumField<const Values extends readonly [string, ...string[]]>(
  values: Values,
): Field<Values[number]> {
  const allowed = new Set<string>(values);
  return {
    parse(value, name) {
      if (typeof value !== 'string' || !allowed.has(value)) {
        return invalid(`${name} must be one of: ${values.join(', ')}`);
      }
      // Membership was checked against the exact configured literal set.
      return value;
    },
  };
}

/**
 * Infer the entity type from its runtime field codecs; validate unknown input
 * without class-validator or unsafe spreading of the request body.
 */
export function defineCrudResource<const S extends FieldMap>(
  name: string,
  fields: S,
  validate?: (data: Readonly<FieldsOf<S>>) => void,
): CrudResource<FieldsOf<S>> {
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(name)) {
    throw new Error(`Invalid CRUD resource name: ${name}`);
  }
  const schema = Object.freeze({ ...fields });
  const keys = Object.keys(schema);
  if (!keys.length)
    throw new Error(`CRUD resource ${name} needs at least one field`);
  for (const key of keys) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) || RESERVED_FIELDS.has(key)) {
      throw new Error(`Invalid or managed CRUD field: ${key}`);
    }
  }

  function parse(input: unknown, partial: boolean) {
    const record = asRecord(input);
    const supplied = Object.keys(record);
    for (const key of supplied) {
      if (!Object.hasOwn(schema, key))
        invalid(`Unknown or managed field: ${key}`);
    }
    if (partial && !supplied.length)
      invalid('PATCH must contain at least one field');

    const selected = partial ? supplied : keys;
    return Object.fromEntries(
      selected.map((key) => {
        if (!Object.hasOwn(record, key))
          invalid(`Missing required field: ${key}`);
        return [key, schema[key].parse(record[key], key)] as const;
      }),
    );
  }

  return Object.freeze({
    name,
    parseCreate(input: unknown): FieldsOf<S> {
      // All declared fields passed their corresponding codecs above.
      const data = parse(input, false) as FieldsOf<S>;
      validate?.(data);
      return data;
    },
    applyPatch(current: Readonly<FieldsOf<S>>, input: unknown): FieldsOf<S> {
      const changes = parse(input, true) as Partial<FieldsOf<S>>;
      const data = { ...current, ...changes } as FieldsOf<S>;
      // Cross-field rules observe the fully merged candidate, not just PATCH.
      validate?.(data);
      return data;
    },
  });
}
