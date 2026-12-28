import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import type { Placement } from '../src/extensibility/transactional-outbox/outbox.contract';
import type { QuoteResult } from '../src/extensibility/scoped-command-bus/quote.commands';

describe('Advanced extensibility (e2e)', () => {
  let app: INestApplication<App>;
  const base = '/extensibility/advanced';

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

  it('resolves two discovered handlers inside one logical scope', async () => {
    const response = await request(app.getHttpServer())
      .post(base + '/commands/quote')
      .send({ quantity: 3, unitPriceCents: 500 })
      .expect(201);
    const result = response.body as {
      quote: QuoteResult;
      audit: { correlationId: string; scopeId: string };
    };
    expect(result.quote.totalCents).toBe(1500);
    expect(result.quote.scopeId).toBe(result.audit.scopeId);
    expect(result.quote.correlationId).toBe(result.audit.correlationId);
    await request(app.getHttpServer())
      .post(base + '/commands/quote')
      .send({ quantity: 0, unitPriceCents: 500 })
      .expect(400);
  });

  it('compensates a declined checkout and completes a later valid one', async () => {
    const path = base + '/workflow';
    await request(app.getHttpServer())
      .get(path + '/plan')
      .expect(200, {
        steps: ['reserve-stock', 'charge-payment', 'save-order'],
      });
    const denied = await request(app.getHttpServer())
      .post(path + '/checkouts')
      .send({ sku: 'book', quantity: 2, payment: 'declined' })
      .expect(409);
    expect(denied.body).toMatchObject({
      status: 'rolled-back',
      failure: { step: 'charge-payment', code: 'PAYMENT_DECLINED' },
      compensation: [{ step: 'reserve-stock', status: 'compensated' }],
    });
    const placed = await request(app.getHttpServer())
      .post(path + '/checkouts')
      .send({ sku: 'book', quantity: 10, payment: 'approved' })
      .expect(201);
    expect(placed.body).toMatchObject({
      status: 'completed',
      order: { sku: 'book', quantity: 10, totalCents: 15000 },
    });
  });

  it('creates an idempotent order/event and delivers it through leased rows', async () => {
    const path = base + '/outbox';
    const response = await request(app.getHttpServer())
      .post(path + '/orders')
      .set('Idempotency-Key', 'http-order')
      .send({ amountCents: 1200 })
      .expect(201);
    const placement = response.body as Placement;
    expect(placement.replayed).toBe(false);
    await request(app.getHttpServer())
      .get(path + '/orders/' + placement.order.id)
      .expect(200, placement.order);
    await request(app.getHttpServer())
      .post(path + '/orders')
      .set('Idempotency-Key', 'http-order')
      .send({ amountCents: 1200 })
      .expect(201, { ...placement, replayed: true });
    await request(app.getHttpServer())
      .post(path + '/orders')
      .set('Idempotency-Key', 'http-order')
      .send({ amountCents: 1201 })
      .expect(409);
    const delivery = await request(app.getHttpServer())
      .post(path + '/drain')
      .expect(201);
    expect(delivery.body).toEqual([
      {
        eventId: placement.eventId,
        handler: 'sales-projection',
        attempt: 1,
        status: 'delivered',
      },
      {
        eventId: placement.eventId,
        handler: 'order-audit',
        attempt: 1,
        status: 'delivered',
      },
    ]);
    const status = await request(app.getHttpServer())
      .get(path + '/events/' + placement.eventId)
      .expect(200);
    expect(status.body).toMatchObject({
      deliveries: [
        { handler: 'sales-projection', attempts: 1, status: 'delivered' },
        { handler: 'order-audit', attempts: 1, status: 'delivered' },
      ],
    });
  });

  it('enforces tenant boundaries, ownership, explicit deny, lock and optimistic concurrency', async () => {
    const path = base + '/documents';
    await request(app.getHttpServer())
      .get(path + '/own')
      .expect(401);
    await request(app.getHttpServer())
      .get(path + '/foreign')
      .set('Authorization', 'Bearer demo-admin')
      .expect(404);
    await request(app.getHttpServer())
      .get(path + '/foreign')
      .set('Authorization', 'Bearer demo-other-tenant')
      .expect(200);
    await request(app.getHttpServer())
      .get(path + '/own')
      .set('Authorization', 'Bearer demo-suspended')
      .expect(403);
    await request(app.getHttpServer())
      .patch(path + '/team')
      .set('Authorization', 'Bearer demo-editor')
      .send({ title: 'invalid', expectedVersion: 1 })
      .expect(403);
    await request(app.getHttpServer())
      .patch(path + '/locked')
      .set('Authorization', 'Bearer demo-admin')
      .send({ title: 'invalid', expectedVersion: 1 })
      .expect(403);
    await request(app.getHttpServer())
      .patch(path + '/own')
      .set('Authorization', 'Bearer demo-editor')
      .send({ title: 'updated', expectedVersion: 1 })
      .expect(200, { id: 'own', title: 'updated', version: 2, locked: false });
    await request(app.getHttpServer())
      .patch(path + '/own')
      .set('Authorization', 'Bearer demo-editor')
      .send({ title: 'stale', expectedVersion: 1 })
      .expect(409);
  });
});
