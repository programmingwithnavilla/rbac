import { DynamicModule, Module } from '@nestjs/common';
import {
  repositoryToken,
  STORE_OPTIONS,
  StoreEngine,
  StoreOptions,
} from './store.repository';

// Only the root infrastructure module is global, not the feature repositories.
@Module({})
class StoreRootModule {}

@Module({})
export class StoreModule {
  static forRoot(options: StoreOptions): DynamicModule {
    return {
      module: StoreRootModule,
      global: true,
      providers: [{ provide: STORE_OPTIONS, useValue: options }, StoreEngine],
      exports: [StoreEngine],
    };
  }

  static forFeature(...collections: string[]): DynamicModule {
    const providers = [...new Set(collections)].map((name) => ({
      provide: repositoryToken(name),
      inject: [StoreEngine],
      useFactory: (engine: StoreEngine) => engine.repository(name),
    }));
    return {
      module: StoreModule,
      providers,
      exports: providers.map((provider) => provider.provide),
    };
  }
}
