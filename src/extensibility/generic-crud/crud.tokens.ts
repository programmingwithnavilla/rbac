import { Inject } from '@nestjs/common';

export function crudRepositoryToken(name: string) {
  return `GENERIC_CRUD_REPOSITORY:${name}`;
}

export function crudServiceToken(name: string) {
  return `GENERIC_CRUD_SERVICE:${name}`;
}

export function InjectCrudService(name: string) {
  return Inject(crudServiceToken(name));
}
