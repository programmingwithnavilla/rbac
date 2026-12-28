import {
  DynamicModule,
  Injectable,
  Module,
  ModuleMetadata,
  Provider,
  Type,
} from '@nestjs/common';
import { CrudRepository, CrudResource } from './crud.contract';
import { createCrudController } from './crud-controller.factory';
import { CrudErrorFilter } from './crud-http.filter';
import { CrudService } from './crud.service';
import { crudRepositoryToken, crudServiceToken } from './crud.tokens';
import { MemoryCrudRepository } from './memory-crud.repository';

@Injectable()
class CrudResourceRegistry {
  private readonly names = new Set<string>();

  claim(name: string) {
    if (this.names.has(name))
      throw new Error(`Duplicate CRUD resource: ${name}`);
    this.names.add(name);
  }
}

// This static infrastructure module is shared by feature registrations
// within one Nest container, not process-global.
@Module({ providers: [CrudResourceRegistry], exports: [CrudResourceRegistry] })
class CrudInfrastructureModule {}

export interface CrudFeatureOptions<T extends object> {
  imports?: ModuleMetadata['imports'];
  repository?: Type<CrudRepository<T>>;
}

@Module({})
export class GenericCrudModule {
  static forFeature<T extends object>(
    resource: CrudResource<T>,
    options: CrudFeatureOptions<T> = {},
  ): DynamicModule {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(resource.name)) {
      throw new Error(`Invalid CRUD resource name: ${resource.name}`);
    }
    const repositoryToken = crudRepositoryToken(resource.name);
    const serviceToken = crudServiceToken(resource.name);
    const repositoryProvider: Provider = options.repository
      ? { provide: repositoryToken, useClass: options.repository }
      : {
          provide: repositoryToken,
          useFactory: () => new MemoryCrudRepository<T>(),
        };

    return {
      module: GenericCrudModule,
      imports: [CrudInfrastructureModule, ...(options.imports ?? [])],
      controllers: [createCrudController<T>(resource.name)],
      providers: [
        repositoryProvider,
        CrudErrorFilter,
        {
          // Claim once at bootstrap, even if the repository and service are
          // request-scoped. Registration must not bubble with request scope.
          provide: Symbol(`CRUD_REGISTRATION:${resource.name}`),
          inject: [CrudResourceRegistry],
          useFactory: (registry: CrudResourceRegistry) => {
            registry.claim(resource.name);
            return true;
          },
        },
        {
          provide: serviceToken,
          inject: [repositoryToken],
          useFactory: (repository: CrudRepository<T>) =>
            new CrudService(resource, repository),
        },
      ],
      exports: [serviceToken],
    };
  }
}
