import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import type { ScopeService } from '../src/extensibility/scopes/scope.service';

const stringMatcher: unknown = expect.any(String);

describe('Extensibility lab (e2e)', () => {
  let app: INestApplication<App>;
  const base = '/extensibility';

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

  it('01: injects the configured notification transport', async () => {
    const response = await request(app.getHttpServer())
      .post(base + '/providers/send')
      .send({ message: 'Hello' })
      .expect(201);
    expect(response.body).toEqual({
      transport: stringMatcher,
      sender: 'extensibility-lab',
      message: 'Hello',
    });
    await request(app.getHttpServer())
      .post(base + '/providers/send')
      .send({ message: 5 })
      .expect(400);
  });

  it('02: picks a shipping strategy and rejects unknown strategies/invalid input', async () => {
    await request(app.getHttpServer())
      .get(base + '/strategies/express?weight=1500')
      .expect(200, {
        strategy: 'express',
        weightGrams: 1500,
        amountCents: 1300,
      });
    await request(app.getHttpServer())
      .get(base + '/strategies/missing?weight=1')
      .expect(400);
    await request(app.getHttpServer())
      .get(base + '/strategies/standard?weight=-1')
      .expect(400);
  });

  it('03: isolates sync and async module configuration', async () => {
    await request(app.getHttpServer())
      .get(base + '/config/plain?message=hello')
      .expect(200, { message: 'plain: hello' });
    await request(app.getHttpServer())
      .get(base + '/config/priority?message=hello')
      .expect(200, { message: 'priority: HELLO' });
  });

  it('04: discovers registered plugins at startup', async () => {
    await request(app.getHttpServer())
      .get(base + '/plugins')
      .expect(200, ['reverse', 'uppercase']);
    await request(app.getHttpServer())
      .post(base + '/plugins/reverse')
      .send({ input: 'abc' })
      .expect(201, {
        command: 'reverse',
        result: 'cba',
      });
    await request(app.getHttpServer())
      .post(base + '/plugins/missing')
      .send({ input: 'abc' })
      .expect(400);
  });

  it('05: executes ordered pipeline stages and rejects blank text', async () => {
    await request(app.getHttpServer())
      .post(base + '/pipeline')
      .send({ text: '  mail  me@example.com  ' })
      .expect(201, {
        output: 'mail [email]',
        steps: ['normalize-whitespace', 'require-content', 'mask-emails'],
      });
    await request(app.getHttpServer())
      .post(base + '/pipeline')
      .send({ text: '  ' })
      .expect(400);
  });

  it('06: publishes a domain event to multiple subscribers', async () => {
    const response = await request(app.getHttpServer())
      .post(base + '/events/orders')
      .send({ amountCents: 1250 })
      .expect(201);
    expect(response.body).toEqual({
      order: { id: stringMatcher, amountCents: 1250 },
      deliveries: [
        { subscriber: 'audit', status: 'handled' },
        { subscriber: 'metrics', status: 'handled' },
      ],
    });
    await request(app.getHttpServer())
      .post(base + '/events/orders')
      .send({ amountCents: -1 })
      .expect(400);
  });

  it('07: protects demo routes with 401/403 and additive permissions', async () => {
    const path = base + '/rbac/documents';
    await request(app.getHttpServer()).get(path).expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer invalid')
      .expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer demo-viewer')
      .expect(200, { action: 'read', demo: true });
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', 'Bearer demo-viewer')
      .expect(403);
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', 'Bearer demo-editor')
      .expect(201, { action: 'write', demo: true });
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer demo-editor')
      .expect(403);
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer demo-admin')
      .expect(200, { action: 'delete', demo: true });
  });

  it('08: applies opt-in response formatting and maps domain errors', async () => {
    const path = base + '/cross-cutting';
    await request(app.getHttpServer())
      .get(path + '/plain')
      .expect(200, { status: 'ok' });
    await request(app.getHttpServer())
      .get(path + '/invoices/invoice-1')
      .expect(200, {
        schema: 'invoice.v1',
        data: { id: 'invoice-1', amountCents: 2500 },
      });
    await request(app.getHttpServer())
      .get(path + '/invoices/missing')
      .expect(404, {
        error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found' },
      });
  });

  it('09: configures a DI-backed pipe per route', async () => {
    await request(app.getHttpServer())
      .get(base + '/pipes/slug')
      .query({ name: 'Café Au Lait' })
      .expect(200, { identifier: 'cafe-au-lait' });
    await request(app.getHttpServer())
      .get(base + '/pipes/key')
      .query({ name: 'Café Au Lait' })
      .expect(200, { identifier: 'cafe_au_lait' });
    await request(app.getHttpServer())
      .get(base + '/pipes/key')
      .query({ name: 'a'.repeat(21) })
      .expect(400);
  });

  it('10: observes scope lifetimes over two requests', async () => {
    const first = await request(app.getHttpServer())
      .get(base + '/scopes')
      .expect(200);
    const second = await request(app.getHttpServer())
      .get(base + '/scopes')
      .expect(200);
    expect(second.body).toEqual({
      singletonId: stringMatcher,
      requestId: stringMatcher,
      transientByConsumer: {
        audit: stringMatcher,
        metrics: stringMatcher,
      },
    });
    const firstScope = first.body as ReturnType<ScopeService['inspect']>;
    const secondScope = second.body as ReturnType<ScopeService['inspect']>;
    expect(secondScope.singletonId).toBe(firstScope.singletonId);
    expect(secondScope.transientByConsumer).toEqual(
      firstScope.transientByConsumer,
    );
    expect(secondScope.requestId).not.toBe(firstScope.requestId);
    expect(firstScope.transientByConsumer.audit).not.toBe(
      firstScope.transientByConsumer.metrics,
    );
  });

  it('11: initializes the optional module on first valid request only', async () => {
    const path = base + '/lazy';
    await request(app.getHttpServer())
      .get(path + '/status')
      .expect(200, { loaded: false });
    await request(app.getHttpServer())
      .get(path + '/report?count=0')
      .expect(400);
    await request(app.getHttpServer())
      .get(path + '/status')
      .expect(200, { loaded: false });
    await request(app.getHttpServer())
      .get(path + '/report?count=10')
      .expect(200, { count: 10, sum: 55 });
    await request(app.getHttpServer())
      .get(path + '/status')
      .expect(200, { loaded: true });
  });

  it('12: serves both API contracts without breaking the starter route', async () => {
    await request(app.getHttpServer())
      .get('/v1' + base + '/catalog/book-1')
      .expect(200, {
        id: 'book-1',
        name: 'Architecture workbook',
        priceCents: 3200,
      });
    await request(app.getHttpServer())
      .get('/v2' + base + '/catalog/book-1')
      .expect(200, {
        id: 'book-1',
        name: 'Architecture workbook',
        price: { amountCents: 3200, currency: 'EUR' },
      });
    await request(app.getHttpServer())
      .get(base + '/catalog/book-1')
      .expect(404);
    await request(app.getHttpServer()).get('/').expect(200, 'Hello World!');
  });

  it('13: registers isolated named repositories with a shared root store', async () => {
    const path = base + '/repositories';
    await request(app.getHttpServer())
      .post(path + '/books/one')
      .send({ value: 'book' })
      .expect(201);
    await request(app.getHttpServer())
      .get(path + '/notes/one')
      .expect(404);
    await request(app.getHttpServer())
      .post(path + '/notes/one')
      .send({ value: 'note' })
      .expect(201);
    await request(app.getHttpServer())
      .get(path + '/books/one')
      .expect(200, { id: 'one', value: 'book' });
    await request(app.getHttpServer())
      .get(path + '/notes/one')
      .expect(200, { id: 'one', value: 'note' });
  });

  it('14: propagates isolated middleware context into async singleton services', async () => {
    const [first, second] = await Promise.all([
      request(app.getHttpServer())
        .get(base + '/context')
        .expect(200),
      request(app.getHttpServer())
        .get(base + '/context')
        .expect(200),
    ]);
    const firstId = first.get('X-Request-Id');
    const secondId = second.get('X-Request-Id');
    expect(firstId).toBeDefined();
    expect(secondId).toBeDefined();
    expect(firstId).not.toBe(secondId);
    expect(first.body).toEqual({ requestId: firstId, auditRequestId: firstId });
    expect(second.body).toEqual({
      requestId: secondId,
      auditRequestId: secondId,
    });
  });
});
