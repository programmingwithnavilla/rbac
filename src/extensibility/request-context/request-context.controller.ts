import { Controller, Get, Injectable } from '@nestjs/common';
import { RequestContextService } from './request-context.service';

@Injectable()
export class ContextAuditService {
  constructor(private readonly context: RequestContextService) {}

  async record() {
    // Simulate an asynchronous dependency boundary.
    await Promise.resolve();
    return { auditRequestId: this.context.current().requestId };
  }
}

@Controller('extensibility/context')
export class RequestContextController {
  constructor(
    private readonly context: RequestContextService,
    private readonly audit: ContextAuditService,
  ) {}

  @Get()
  async inspect() {
    const requestId = this.context.current().requestId;
    return { requestId, ...(await this.audit.record()) };
  }
}
