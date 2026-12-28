import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

describe('API versioning', () => {
  it('supports separate public contracts using the same domain implementation', () => {
    const controller = new CatalogController(new CatalogService());
    expect(controller.v1('book-1')).toEqual({
      id: 'book-1',
      name: 'Architecture workbook',
      priceCents: 3200,
    });
    expect(controller.v2('book-1')).toEqual({
      id: 'book-1',
      name: 'Architecture workbook',
      price: { amountCents: 3200, currency: 'EUR' },
    });
    expect(() => controller.v1('missing')).toThrow('Product not found');
  });
});
