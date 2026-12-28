import { Test } from '@nestjs/testing';
import { createIdentifierPipe, IdentifierNormalizer } from './identifier.pipe';

describe('Parameterized pipe mixin', () => {
  it('injects dependencies while allowing new per-route limits', async () => {
    const NewPipe = createIdentifierPipe({ separator: '_', maxLength: 5 });
    const module = await Test.createTestingModule({
      providers: [NewPipe, IdentifierNormalizer],
    }).compile();
    const pipe = module.get(NewPipe);
    expect(pipe.transform('  A B ', { type: 'query' })).toBe('a_b');
    expect(() => pipe.transform('long identifier', { type: 'query' })).toThrow(
      'Identifier must contain',
    );
    expect(() => pipe.transform(['a', 'b'], { type: 'query' })).toThrow(
      'name must be',
    );
    await module.close();
  });
});
