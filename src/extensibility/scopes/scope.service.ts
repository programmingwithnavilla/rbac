import { Injectable, Scope } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

@Injectable()
export class SingletonIdentity {
  readonly id = randomUUID();
}

@Injectable({ scope: Scope.REQUEST })
export class RequestIdentity {
  readonly id = randomUUID();
}

@Injectable({ scope: Scope.TRANSIENT })
export class ConsumerIdentity {
  readonly id = randomUUID();
}

@Injectable()
export class AuditConsumer {
  constructor(readonly identity: ConsumerIdentity) {}
}

@Injectable()
export class MetricsConsumer {
  constructor(readonly identity: ConsumerIdentity) {}
}

@Injectable()
export class ScopeService {
  constructor(
    private readonly singleton: SingletonIdentity,
    private readonly request: RequestIdentity,
    private readonly audit: AuditConsumer,
    private readonly metrics: MetricsConsumer,
  ) {}

  inspect() {
    return {
      singletonId: this.singleton.id,
      requestId: this.request.id,
      transientByConsumer: {
        audit: this.audit.identity.id,
        metrics: this.metrics.identity.id,
      },
    };
  }
}
