export const NOTIFICATION_TRANSPORT = Symbol('NOTIFICATION_TRANSPORT');
export const NOTIFICATION_OPTIONS = Symbol('NOTIFICATION_OPTIONS');

export interface NotificationOptions {
  sender: string;
}

export interface NotificationReceipt {
  transport: string;
  sender: string;
  message: string;
}

export interface NotificationTransport {
  send(sender: string, message: string): NotificationReceipt;
}
