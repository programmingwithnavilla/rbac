import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import type {
  EntityRecord,
  ResourceFields,
} from '../src/extensibility/generic-crud/crud.contract';
import type { bookResource } from '../src/extensibility/generic-crud/book.resource';

describe('Generic CRUD (e2e)', () => {
  let app: INestApplication<App>;
  const base = '/extensibility/generic-crud';
  const book = {
    title: 'Patterns',
    author: 'A. Writer',
    priceCents: 1500,
    published: true,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('generates a full HTTP lifecycle with Location, ETag, pagination and conditional writes', async () => {
    const createdResponse = await request(app.getHttpServer())
      .post(base + '/books')
      .send(book)
      .expect(201)
      .expect('ETag', '"1"');
    const created = createdResponse.body as EntityRecord<
      ResourceFields<typeof bookResource>
    >;
    const path = base + '/books/' + created.id;
    expect(createdResponse.get('Location')).toBe(path);
    expect(created.data).toEqual(book);
    expect(created.version).toBe(1);

    await request(app.getHttpServer())
      .get(path)
      .expect(200)
      .expect('ETag', '"1"');
    await request(app.getHttpServer())
      .get(base + '/books?offset=0&limit=1')
      .expect(200, {
        items: [created],
        total: 1,
        limit: 1,
        offset: 0,
      });
    await request(app.getHttpServer())
      .patch(path)
      .send({ title: 'No precondition' })
      .expect(428);
    await request(app.getHttpServer())
      .patch(path)
      .set('If-Match', 'W/"1"')
      .send({ title: 'Invalid' })
      .expect(400);
    await request(app.getHttpServer())
      .patch(path)
      .set('If-Match', '"1"')
      .send({ version: 9 })
      .expect(400);
    const updated = await request(app.getHttpServer())
      .patch(path)
      .set('If-Match', '"1"')
      .send({ title: 'New title' })
      .expect(200)
      .expect('ETag', '"2"');
    expect(updated.body).toMatchObject({
      version: 2,
      data: { ...book, title: 'New title' },
    });
    await request(app.getHttpServer())
      .patch(path)
      .set('If-Match', '"1"')
      .send({ title: 'Stale' })
      .expect(412, {
        code: 'STALE_VERSION',
        message: 'Record has changed',
      });
    await request(app.getHttpServer())
      .delete(path)
      .set('If-Match', '"1"')
      .expect(412);
    await request(app.getHttpServer())
      .delete(path)
      .set('If-Match', '"2"')
      .expect(204);
    await request(app.getHttpServer()).get(path).expect(404);
  });

  it('serves a second resource with separate schema and repository, validating merged patches', async () => {
    const path = base + '/projects';
    await request(app.getHttpServer()).post(path).send(book).expect(400);
    const response = await request(app.getHttpServer())
      .post(path)
      .send({ name: 'Project', minSeats: 5, maxSeats: 10, status: 'draft' })
      .expect(201);
    const record = response.body as { id: string };
    await request(app.getHttpServer())
      .get(base + '/books/' + record.id)
      .expect(404);
    await request(app.getHttpServer())
      .patch(path + '/' + record.id)
      .set('If-Match', '"1"')
      .send({ maxSeats: 3 })
      .expect(400, {
        code: 'INVALID_INPUT',
        message: 'minSeats cannot exceed maxSeats',
      });
    await request(app.getHttpServer())
      .get(path + '/' + record.id)
      .expect('ETag', '"1"');
    await request(app.getHttpServer())
      .patch(path + '/' + record.id)
      .set('If-Match', '"1"')
      .send({ minSeats: 2, maxSeats: 3 })
      .expect(200)
      .expect('ETag', '"2"');
  });
});
