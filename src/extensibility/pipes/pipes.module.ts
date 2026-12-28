import { Module } from '@nestjs/common';
import { IdentifierNormalizer } from './identifier.pipe';
import { PipesController } from './pipes.controller';

@Module({ controllers: [PipesController], providers: [IdentifierNormalizer] })
export class PipesModule {}
