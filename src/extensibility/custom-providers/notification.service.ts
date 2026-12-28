import { Inject, Injectable } from '@nestjs/common';
import {
  NOTIFICATION_OPTIONS,
  NOTIFICATION_TRANSPORT,
  type NotificationOptions,
  type NotificationTransport,
} from './notification.port';

@Injectable()
export class NotificationService {
  constructor(
    @Inject(NOTIFICATION_TRANSPORT)
    private readonly transport: NotificationTransport,
    @Inject(NOTIFICATION_OPTIONS)
    private readonly options: NotificationOptions,
  ) {}

  send(message: string) {
    return this.transport.send(this.options.sender, message);
  }
}
