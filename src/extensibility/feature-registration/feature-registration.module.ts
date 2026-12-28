import { Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { requiredText } from '../input';
import { StoreModule } from './store.module';
import { InjectRepository, MemoryRepository } from './store.repository';

@Controller('extensibility/repositories/books')
class BooksController {
  constructor(
    @InjectRepository('books') private readonly books: MemoryRepository,
  ) {}

  @Post(':id')
  put(@Param('id') id: string, @Body('value') value: unknown) {
    return this.books.put(
      requiredText(id, 'id', 80),
      requiredText(value, 'value'),
    );
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.books.get(requiredText(id, 'id', 80));
  }
}

@Module({
  imports: [StoreModule.forFeature('books')],
  controllers: [BooksController],
})
class BooksFeatureModule {}

@Controller('extensibility/repositories/notes')
class NotesController {
  constructor(
    @InjectRepository('notes') private readonly notes: MemoryRepository,
  ) {}

  @Post(':id')
  put(@Param('id') id: string, @Body('value') value: unknown) {
    return this.notes.put(
      requiredText(id, 'id', 80),
      requiredText(value, 'value'),
    );
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.notes.get(requiredText(id, 'id', 80));
  }
}

@Module({
  imports: [StoreModule.forFeature('notes')],
  controllers: [NotesController],
})
class NotesFeatureModule {}

@Module({
  imports: [
    StoreModule.forRoot({ namespace: 'extensibility-lab' }),
    BooksFeatureModule,
    NotesFeatureModule,
  ],
})
export class FeatureRegistrationModule {}
