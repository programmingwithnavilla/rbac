import { Module } from '@nestjs/common';
import {
  booleanField,
  defineCrudResource,
  integerField,
  textField,
} from './crud.schema';
import { GenericCrudModule } from './generic-crud.module';

export const bookResource = defineCrudResource('books', {
  title: textField(120),
  author: textField(100),
  priceCents: integerField(0, 10000000),
  published: booleanField(),
});

@Module({ imports: [GenericCrudModule.forFeature(bookResource)] })
export class BooksCrudModule {}
