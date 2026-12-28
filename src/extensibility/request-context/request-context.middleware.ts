import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { RequestContextService } from './request-context.service';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  constructor(private readonly context: RequestContextService) {}

  use(_request: Request, response: Response, next: NextFunction) {
    const requestId = randomUUID();
    response.setHeader('X-Request-Id', requestId);
    this.context.run(Object.freeze({ requestId }), next);
  }
}
