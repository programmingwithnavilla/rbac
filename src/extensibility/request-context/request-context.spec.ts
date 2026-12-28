import { Test } from '@nestjs/testing';
import {
  ContextAuditService,
  RequestContextController,
} from './request-context.controller';
import { RequestContextModule } from './request-context.module';
import { RequestContextService } from './request-context.service';

describe('Async request context extension', () => {
  it('preserves independent contexts in concurrent async work, through singleton services', async () => {
    const module = await Test.createTestingModule({
      imports: [RequestContextModule],
    }).compile();
    const context = module.get(RequestContextService);
    const audit = module.get(ContextAuditService);
    const controller = module.get(RequestContextController);
    expect(() => context.current()).toThrow('Request context not initialized');
    await expect(
      Promise.all([
        context.run({ requestId: 'first' }, () => controller.inspect()),
        context.run({ requestId: 'second' }, () => controller.inspect()),
        context.run({ requestId: 'extended-feature' }, () => audit.record()),
      ]),
    ).resolves.toEqual([
      { requestId: 'first', auditRequestId: 'first' },
      { requestId: 'second', auditRequestId: 'second' },
      { auditRequestId: 'extended-feature' },
    ]);
    expect(() => context.current()).toThrow('Request context not initialized');
    await module.close();
  });
});
