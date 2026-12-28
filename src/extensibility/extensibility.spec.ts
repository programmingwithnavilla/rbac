import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module';
import { configureApp } from '../configure-app';
import { PluginRegistry } from './plugins/plugin-registry.service';
import { LazyReportService } from './lazy-loading/lazy-report.service';

describe('Full application initialization', () => {
  it('builds the whole Nest application with all controllers and lifecycle hooks', async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = module.createNestApplication();
    configureApp(app);
    try {
      // No port binding: useful for CI runners with restricted network access.
      await app.init();
      expect(app.get(PluginRegistry).list()).toEqual(['reverse', 'uppercase']);
      expect(app.get(LazyReportService).status()).toEqual({ loaded: false });
    } finally {
      await app.close();
    }
  });
});
