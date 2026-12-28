import { Module } from '@nestjs/common';
import { BooksCrudModule } from './book.resource';
import { ProjectsCrudModule } from './project.resource';

@Module({ imports: [BooksCrudModule, ProjectsCrudModule] })
export class GenericCrudExamplesModule {}
