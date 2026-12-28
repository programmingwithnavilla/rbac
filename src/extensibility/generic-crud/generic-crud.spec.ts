import { Injectable, Module, Scope } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { ContextIdFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { bookResource } from './book.resource';
import { createCrudController, parseIfMatch } from './crud-controller.factory';
import {
  CrudError,
  CrudRepository,
  EntityRecord,
  Field,
  PageRequest,
  ResourceFields,
} from './crud.contract';
import {
  defineCrudResource,
  enumField,
  integerField,
  textField,
} from './crud.schema';
import { CrudService } from './crud.service';
import { crudRepositoryToken, crudServiceToken } from './crud.tokens';
import { GenericCrudExamplesModule } from './generic-crud-examples.module';
import { GenericCrudModule } from './generic-crud.module';
import { MemoryCrudRepository } from './memory-crud.repository';
import { projectResource } from './project.resource';

type Book = ResourceFields<typeof bookResource>;
type Project = ResourceFields<typeof projectResource>;

const book: Book = {
  title: 'Patterns',
  author: 'A. Writer',
  priceCents: 1500,
  published: true,
};

function taskReference(): Field<string> {
  return {
    parse(value, name) {
      if (typeof value !== 'string' || !/^TASK-\d{3}$/.test(value)) {
        throw new CrudError('INVALID_INPUT', `${name} must match TASK-NNN`);
      }
      return value;
    },
  };
}

const taskResource = defineCrudResource('tasks', {
  reference: taskReference(),
  state: enumField(['todo', 'done']),
  estimatedMinutes: integerField(1, 1000),
});
type Task = ResourceFields<typeof taskResource>;

/**
 * Test feature: a request-scoped, async adapter backed by a separately
 * imported singleton store. The generic controller/service stay unchanged.
 */
@Injectable()
class TaskStorage {
  readonly repository = new MemoryCrudRepository<Task>();
  writes = 0;
}

@Module({ providers: [TaskStorage], exports: [TaskStorage] })
class TaskStorageModule {}

@Injectable({ scope: Scope.REQUEST })
class TaskRepository implements CrudRepository<Task> {
  constructor(private readonly storage: TaskStorage) {}

  insert(record: EntityRecord<Task>) {
    this.storage.writes++;
    return Promise.resolve(this.storage.repository.insert(record));
  }

  find(id: string) {
    return Promise.resolve(this.storage.repository.find(id));
  }

  list(page: PageRequest) {
    return Promise.resolve(this.storage.repository.list(page));
  }

  replace(id: string, version: number, data: Task, updatedAt: string) {
    this.storage.writes++;
    return Promise.resolve(
      this.storage.repository.replace(id, version, data, updatedAt),
    );
  }

  remove(id: string, version: number) {
    this.storage.writes++;
    return Promise.resolve(this.storage.repository.remove(id, version));
  }
}

@Module({
  imports: [
    GenericCrudModule.forFeature(taskResource, {
      imports: [TaskStorageModule],
      repository: TaskRepository,
    }),
  ],
})
class TasksFeatureModule {}

describe('Generic CRUD Module', () => {
  it('creates independent resources, services, repositories and routes from their schemas', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule],
    }).compile();
    try {
      const books = module.get<CrudService<Book>>(crudServiceToken('books'));
      const projects = module.get<CrudService<Project>>(
        crudServiceToken('projects'),
      );

      const createdBook = await books.create(book);
      const project = await projects.create({
        name: 'New project',
        minSeats: 2,
        maxSeats: 5,
        status: 'draft',
      });

      expect(createdBook.data).toEqual(book);
      expect(project.data).toEqual({
        name: 'New project',
        minSeats: 2,
        maxSeats: 5,
        status: 'draft',
      });
      expect(createdBook.version).toBe(1);
      expect(await books.list({ offset: 0, limit: 1 })).toEqual({
        offset: 0,
        limit: 1,
        total: 1,
        items: [createdBook],
      });
      expect(await projects.list({ offset: 0, limit: 1 })).toEqual({
        offset: 0,
        limit: 1,
        total: 1,
        items: [project],
      });
      await expect(books.find(project.id)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      expect(module.get(crudRepositoryToken('books'))).not.toBe(
        module.get(crudRepositoryToken('projects')),
      );

      // The factory gives every controller both distinct identity and path.
      const booksController = createCrudController<Book>('books');
      const projectsController = createCrudController<Project>('projects');
      expect(booksController).not.toBe(projectsController);
      expect(Reflect.getMetadata(PATH_METADATA, booksController)).toBe(
        'extensibility/generic-crud/books',
      );
      expect(Reflect.getMetadata(PATH_METADATA, projectsController)).toBe(
        'extensibility/generic-crud/projects',
      );
    } finally {
      await module.close();
    }
  });

  it('rejects unknown and managed fields, missing fields, invalid types, prototype keys and empty patches', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule],
    }).compile();
    try {
      const books = module.get<CrudService<Book>>(crudServiceToken('books'));
      await expect(
        books.create({ ...book, id: 'attacker-chosen' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(
        books.create({ ...book, priceCents: '1500' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(
        books.create({ title: 'Missing other fields' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      const malicious: unknown = JSON.parse(
        '{"__proto__":{"polluted":true},"title":"test","author":"A","priceCents":1,"published":true}',
      );
      await expect(books.create(malicious)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });

      const record = await books.create(book);
      await expect(books.patch(record.id, 1, {})).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
      await expect(
        books.patch(record.id, 1, { version: 99 }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(
        books.patch(record.id, 1, { published: 'false' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(books.list({ offset: -1, limit: 20 })).rejects.toMatchObject(
        { code: 'INVALID_INPUT' },
      );
      await expect(books.list({ offset: 0, limit: 101 })).rejects.toMatchObject(
        { code: 'INVALID_INPUT' },
      );
      expect(await books.find(record.id)).toEqual(record);
    } finally {
      await module.close();
    }
  });

  it('validates cross-field constraints against the merged PATCH candidate', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule],
    }).compile();
    try {
      const projects = module.get<CrudService<Project>>(
        crudServiceToken('projects'),
      );
      await expect(
        projects.create({
          name: 'Invalid',
          minSeats: 10,
          maxSeats: 1,
          status: 'draft',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      const created = await projects.create({
        name: 'Valid',
        minSeats: 5,
        maxSeats: 10,
        status: 'draft',
      });
      await expect(
        projects.patch(created.id, 1, { maxSeats: 3 }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(
        projects.patch(created.id, 1, { status: 'unknown' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });

      const updated = await projects.patch(created.id, 1, {
        minSeats: 2,
        maxSeats: 3,
        status: 'active',
      });
      expect(updated).toMatchObject({
        version: 2,
        createdAt: created.createdAt,
        data: { name: 'Valid', minSeats: 2, maxSeats: 3, status: 'active' },
      });
      // This assignment also checks that the inferred enum type is preserved.
      const status: 'draft' | 'active' = updated.data.status;
      expect(status).toBe('active');
    } finally {
      await module.close();
    }
  });

  it('atomically rejects concurrent stale writers and version-mismatched deletes', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule],
    }).compile();
    try {
      const books = module.get<CrudService<Book>>(crudServiceToken('books'));
      const created = await books.create(book);
      const results = await Promise.allSettled([
        books.patch(created.id, 1, { title: 'Winner A' }),
        books.patch(created.id, 1, { title: 'Winner B' }),
      ]);
      const successes = results.filter(
        (result) => result.status === 'fulfilled',
      );
      const failures = results.filter((result) => result.status === 'rejected');
      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect(failures[0].reason).toMatchObject({ code: 'STALE_VERSION' });
      const latest = await books.find(created.id);
      expect(latest.version).toBe(2);

      await expect(books.remove(created.id, 1)).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      expect(await books.find(created.id)).toEqual(latest);
      await books.remove(created.id, 2);
      await expect(books.find(created.id)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      expect(await books.list({ offset: 0, limit: 20 })).toEqual({
        offset: 0,
        limit: 20,
        total: 0,
        items: [],
      });
    } finally {
      await module.close();
    }
  });

  it('returns detached records and enforces bounded pagination', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule],
    }).compile();
    try {
      const books = module.get<CrudService<Book>>(crudServiceToken('books'));
      const first = await books.create(book);
      const second = await books.create({ ...book, title: 'Second' });
      first.data.title = 'Local mutation';
      expect((await books.find(first.id)).data.title).toBe('Patterns');
      const page = await books.list({ offset: 1, limit: 1 });
      expect(page).toEqual({ offset: 1, limit: 1, total: 2, items: [second] });
      page.items[0].data.title = 'Another local mutation';
      expect((await books.find(second.id)).data.title).toBe('Second');
      expect(await books.list({ offset: 100, limit: 20 })).toEqual({
        offset: 100,
        limit: 20,
        total: 2,
        items: [],
      });
    } finally {
      await module.close();
    }
  });

  it('adds a new resource, a custom field codec and a request-scoped async repository without changing the engine', async () => {
    const module = await Test.createTestingModule({
      imports: [GenericCrudExamplesModule, TasksFeatureModule],
    }).compile();
    await module.init();
    try {
      const first = await module.resolve<CrudService<Task>>(
        crudServiceToken('tasks'),
        ContextIdFactory.create(),
        { strict: false },
      );
      const second = await module.resolve<CrudService<Task>>(
        crudServiceToken('tasks'),
        ContextIdFactory.create(),
        { strict: false },
      );
      expect(first).not.toBe(second);

      await expect(
        first.create({
          reference: 'invalid',
          state: 'todo',
          estimatedMinutes: 45,
        }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      const task = await first.create({
        reference: 'TASK-001',
        state: 'todo',
        estimatedMinutes: 45,
      });
      expect(await second.find(task.id)).toEqual(task);
      const changed = await second.patch(task.id, 1, { state: 'done' });
      const state: 'todo' | 'done' = changed.data.state;
      expect(state).toBe('done');
      expect(changed.version).toBe(2);
      expect(module.get(TaskStorage).writes).toBe(2);
      // The same store is shared between independently resolved services.
      expect((await first.list({ offset: 0, limit: 10 })).items).toEqual([
        changed,
      ]);
    } finally {
      await module.close();
    }
  });

  it('rejects duplicate resource registrations from independent modules at bootstrap', async () => {
    const conflicting = defineCrudResource('books', { isbn: textField(20) });
    await expect(
      Test.createTestingModule({
        imports: [
          GenericCrudExamplesModule,
          GenericCrudModule.forFeature(conflicting),
        ],
      }).compile(),
    ).rejects.toThrow('Duplicate CRUD resource: books');
  });

  it('rejects invalid resource definitions and managed field names at registration', () => {
    expect(() =>
      defineCrudResource('books/:id', { title: textField(120) }),
    ).toThrow('Invalid CRUD resource name');
    expect(() =>
      defineCrudResource('bad', { version: integerField(1, 10) }),
    ).toThrow('Invalid or managed CRUD field');
    expect(() => defineCrudResource('empty', {})).toThrow(
      'needs at least one field',
    );
    expect(() => integerField(10, 1)).toThrow('Invalid integer field bounds');
    expect(() => textField(0)).toThrow('maxLength');
  });

  it('accepts only a single strong numeric ETag as a write precondition', () => {
    expect(parseIfMatch('"12"')).toBe(12);
    expect(() => parseIfMatch(undefined)).toThrow(
      new CrudError(
        'PRECONDITION_REQUIRED',
        'Send the record ETag in If-Match',
      ),
    );
    for (const header of [
      '1',
      'W/"1"',
      '*',
      '"1", "2"',
      '"0"',
      '"01"',
      '"9007199254740992"',
    ]) {
      expect(() => parseIfMatch(header)).toThrow(CrudError);
    }
  });
});
