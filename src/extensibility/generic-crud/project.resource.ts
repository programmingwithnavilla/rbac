import { Module } from '@nestjs/common';
import { CrudError } from './crud.contract';
import {
  defineCrudResource,
  enumField,
  integerField,
  textField,
} from './crud.schema';
import { GenericCrudModule } from './generic-crud.module';

export const projectResource = defineCrudResource(
  'projects',
  {
    name: textField(100),
    minSeats: integerField(1, 1000),
    maxSeats: integerField(1, 1000),
    status: enumField(['draft', 'active']),
  },
  (project) => {
    if (project.minSeats > project.maxSeats) {
      throw new CrudError('INVALID_INPUT', 'minSeats cannot exceed maxSeats');
    }
  },
);

@Module({ imports: [GenericCrudModule.forFeature(projectResource)] })
export class ProjectsCrudModule {}
