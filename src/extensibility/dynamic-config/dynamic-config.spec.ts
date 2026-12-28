import { Test } from '@nestjs/testing';
import { FormatterModule } from './formatter.module';
import { FormatterService } from './formatter.service';

describe('Configurable module', () => {
  it('creates isolated instances configured by consumers', async () => {
    const plain = FormatterModule.register({ prefix: 'a: ', uppercase: false });
    const priority = FormatterModule.registerAsync({
      useFactory: () => Promise.resolve({ prefix: 'b: ', uppercase: true }),
    });
    const module = await Test.createTestingModule({
      imports: [plain, priority],
    }).compile();
    const first = module.select(plain).get(FormatterService, { strict: true });
    const second = module
      .select(priority)
      .get(FormatterService, { strict: true });
    expect(first).not.toBe(second);
    expect(first.format('test')).toEqual({ message: 'a: test' });
    expect(second.format('test')).toEqual({ message: 'b: TEST' });
    await module.close();
  });
});
