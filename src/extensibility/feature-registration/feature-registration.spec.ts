import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { StoreModule } from './store.module';
import {
  InjectRepository,
  MemoryRepository,
  repositoryToken,
} from './store.repository';

@Injectable()
class TasksService {
  constructor(@InjectRepository('tasks') readonly tasks: MemoryRepository) {}
}

@Module({
  imports: [StoreModule.forFeature('tasks')],
  providers: [TasksService],
})
class TasksModule {}

describe('Named feature registrations', () => {
  it('adds a collection with its own token while reusing the root engine', async () => {
    const module = await Test.createTestingModule({
      imports: [
        StoreModule.forRoot({ namespace: 'test' }),
        StoreModule.forFeature('books'),
        TasksModule,
      ],
    }).compile();
    const books = module.get<MemoryRepository>(repositoryToken('books'));
    const tasks = module.get(TasksService).tasks;
    books.put('1', 'book');
    tasks.put('1', 'task');
    expect(books.namespace).toBe('test');
    expect(tasks.namespace).toBe('test');
    expect(books.get('1')).toEqual({ id: '1', value: 'book' });
    expect(tasks.get('1')).toEqual({ id: '1', value: 'task' });
    expect(() => tasks.get('missing')).toThrow('Record not found');
    await module.close();
  });
});
