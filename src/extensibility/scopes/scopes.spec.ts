import { ContextIdFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ScopeService } from './scope.service';
import { ScopesModule } from './scopes.module';

describe('Provider scopes', () => {
  it('shares singleton and request context but creates a transient per consumer', async () => {
    const module = await Test.createTestingModule({
      imports: [ScopesModule],
    }).compile();
    const context = ContextIdFactory.create();
    const first = (await module.resolve(ScopeService, context)).inspect();
    const same = (await module.resolve(ScopeService, context)).inspect();
    const other = (
      await module.resolve(ScopeService, ContextIdFactory.create())
    ).inspect();
    expect(first).toEqual(same);
    expect(other.singletonId).toBe(first.singletonId);
    expect(other.requestId).not.toBe(first.requestId);
    expect(first.transientByConsumer.audit).not.toBe(
      first.transientByConsumer.metrics,
    );
    expect(other.transientByConsumer).toEqual(first.transientByConsumer);
    await module.close();
  });
});
