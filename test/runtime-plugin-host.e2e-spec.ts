import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

describe('Runtime plugin host (e2e)', () => {
  let app: INestApplication<App>;
  const base = '/extensibility/runtime-plugins';
  const report = {
    title: 'Daily report',
    entries: [{ label: 'Count', value: '42' }],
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

  it('allows activation, validated rendering, and deactivation without restarting', async () => {
    await request(app.getHttpServer())
      .get(base)
      .expect(200, [
        { id: 'json', state: 'disabled', inFlight: 0 },
        { id: 'text', state: 'disabled', inFlight: 0 },
      ]);
    await request(app.getHttpServer())
      .post(base + '/text/render')
      .send(report)
      .expect(409, {
        code: 'PLUGIN_UNAVAILABLE',
        pluginId: 'text',
      });
    await request(app.getHttpServer())
      .post(base + '/text/enable')
      .expect(200, {
        id: 'text',
        state: 'active',
        inFlight: 0,
      });
    await request(app.getHttpServer())
      .post(base + '/text/render')
      .send({ entries: [] })
      .expect(400);
    await request(app.getHttpServer())
      .post(base + '/text/render')
      .send(report)
      .expect(200, {
        mediaType: 'text/plain',
        body: 'Daily report\nCount: 42',
      });
    await request(app.getHttpServer())
      .post(base + '/text/disable')
      .expect(200, {
        id: 'text',
        state: 'disabled',
        inFlight: 0,
      });
    await request(app.getHttpServer())
      .get(base + '/missing')
      .expect(404, {
        code: 'PLUGIN_NOT_FOUND',
        pluginId: 'missing',
      });
    await request(app.getHttpServer())
      .post(base + '/text/render')
      .send(report)
      .expect(409);
  });
});
