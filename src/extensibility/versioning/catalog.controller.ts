import { Controller, Get, Param, Version } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('extensibility/catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get(':id')
  @Version('1')
  v1(@Param('id') id: string) {
    const product = this.catalog.find(id);
    return {
      id: product.id,
      name: product.name,
      priceCents: product.amountCents,
    };
  }

  @Get(':id')
  @Version('2')
  v2(@Param('id') id: string) {
    const product = this.catalog.find(id);
    return {
      id: product.id,
      name: product.name,
      price: { amountCents: product.amountCents, currency: product.currency },
    };
  }
}
