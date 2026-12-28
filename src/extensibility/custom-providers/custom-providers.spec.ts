import { Test } from '@nestjs/testing';
import {
  CustomProvidersModule,
  DEFAULT_TRANSPORT,
} from './custom-providers.module';
import { MemoryTransport } from './notification.adapters';
import {
  NOTIFICATION_TRANSPORT,
  NotificationTransport,
} from './notification.port';
import { NotificationService } from './notification.service';

describe('Custom providers', () => {
  it('replaces the adapter without editing the consumer', async () => {
    const fake: NotificationTransport = {
      send: (sender, message) => ({
        transport: 'third-party',
        sender,
        message,
      }),
    };
    const module = await Test.createTestingModule({
      imports: [CustomProvidersModule],
    })
      .overrideProvider(NOTIFICATION_TRANSPORT)
      .useValue(fake)
      .compile();
    expect(module.get(NotificationService).send('hello')).toEqual({
      transport: 'third-party',
      sender: 'extensibility-lab',
      message: 'hello',
    });
    expect(module.get(MemoryTransport)).toBe(module.get(DEFAULT_TRANSPORT));
    await module.close();
  });
});
