import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class CatalogService {
  find(id: string) {
    if (id !== 'book-1') throw new NotFoundException('Product not found');
    return {
      id,
      name: 'Architecture workbook',
      amountCents: 3200,
      currency: 'EUR',
    };
  }
}
