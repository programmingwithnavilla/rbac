import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { Envelope, EnvelopeInterceptor } from './envelope.interceptor';
import { InvoiceMissing, InvoiceService } from './invoice.service';

class NewController {
  @Envelope('new-feature.v2')
  route(this: void) {}
  raw(this: void) {}
}

function context(method: 'route' | 'raw'): ExecutionContext {
  return {
    getHandler: () => NewController.prototype[method],
    getClass: () => NewController,
  } as unknown as ExecutionContext;
}

describe('Cross-cutting extensions', () => {
  it('opts another controller into the same interceptor using metadata', async () => {
    const interceptor = new EnvelopeInterceptor(new Reflector());
    const handler: CallHandler = { handle: () => of({ id: 1 }) };
    await expect(
      lastValueFrom(interceptor.intercept(context('route'), handler)),
    ).resolves.toEqual({
      schema: 'new-feature.v2',
      data: { id: 1 },
    });
    await expect(
      lastValueFrom(interceptor.intercept(context('raw'), handler)),
    ).resolves.toEqual({ id: 1 });
  });

  it('keeps domain errors independent of HTTP formatting', () => {
    expect(() => new InvoiceService().find('missing')).toThrow(InvoiceMissing);
  });
});
