import { Body, Controller, Post } from '@nestjs/common';
import { requiredText } from '../input';
import { NotificationService } from './notification.service';

@Controller('extensibility/providers')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Post('send')
  send(@Body('message') message: unknown) {
    return this.notifications.send(requiredText(message, 'message'));
  }
}
