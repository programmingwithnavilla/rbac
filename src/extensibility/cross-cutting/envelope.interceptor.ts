import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, map } from 'rxjs';

export const Envelope = Reflector.createDecorator<string>();

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const schema = this.reflector.getAllAndOverride(Envelope, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!schema) return next.handle();
    return next.handle().pipe(map((data) => ({ schema, data })));
  }
}
