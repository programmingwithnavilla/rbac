import { Injectable } from '@nestjs/common';
import {
  NotificationReceipt,
  NotificationTransport,
} from './notification.port';

@Injectable()
export class ConsoleTransport implements NotificationTransport {
  send(sender: string, message: string): NotificationReceipt {
    return { transport: 'console-preview', sender, message };
  }
}

@Injectable()
export class MemoryTransport implements NotificationTransport {
  readonly receipts: NotificationReceipt[] = [];

  send(sender: string, message: string): NotificationReceipt {
    const receipt = { transport: 'memory', sender, message };
    this.receipts.push(receipt);
    return receipt;
  }
}
