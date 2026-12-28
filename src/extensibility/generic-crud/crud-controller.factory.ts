import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  Type,
  UseFilters,
} from '@nestjs/common';
import type { Response } from 'express';
import { CrudError, EntityRecord } from './crud.contract';
import { CrudErrorFilter } from './crud-http.filter';
import { CrudService } from './crud.service';
import { crudServiceToken } from './crud.tokens';

/** Only the deliberately supported strong numeric ETag form is accepted. */
export function parseIfMatch(value: unknown): number {
  if (value === undefined) {
    throw new CrudError(
      'PRECONDITION_REQUIRED',
      'Send the record ETag in If-Match',
    );
  }
  if (typeof value !== 'string' || !/^"[1-9][0-9]*"$/.test(value)) {
    throw new CrudError(
      'INVALID_INPUT',
      'If-Match must be one quoted version, e.g. "1"',
    );
  }
  const version = Number(value.slice(1, -1));
  if (!Number.isSafeInteger(version)) {
    throw new CrudError('INVALID_INPUT', 'Invalid If-Match version');
  }
  return version;
}

function withEtag<T extends object>(
  response: Response,
  record: EntityRecord<T>,
) {
  response.setHeader('ETag', `"${record.version}"`);
  return record;
}

/** One decorated controller class is generated per registered resource. */
export function createCrudController<T extends object>(
  name: string,
): Type<object> {
  @Controller(`extensibility/generic-crud/${name}`)
  @UseFilters(CrudErrorFilter)
  class ResourceController {
    constructor(
      @Inject(crudServiceToken(name)) private readonly service: CrudService<T>,
    ) {}

    @Post()
    async create(
      @Body() input: unknown,
      @Res({ passthrough: true }) response: Response,
    ) {
      const record = await this.service.create(input);
      response.setHeader(
        'Location',
        `/extensibility/generic-crud/${name}/${record.id}`,
      );
      return withEtag(response, record);
    }

    @Get()
    list(
      @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
      @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    ) {
      return this.service.list({ offset, limit });
    }

    @Get(':id')
    async find(
      @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
      @Res({ passthrough: true }) response: Response,
    ) {
      return withEtag(response, await this.service.find(id));
    }

    @Patch(':id')
    async patch(
      @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
      @Headers('if-match') version: unknown,
      @Body() input: unknown,
      @Res({ passthrough: true }) response: Response,
    ) {
      return withEtag(
        response,
        await this.service.patch(id, parseIfMatch(version), input),
      );
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    remove(
      @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
      @Headers('if-match') version: unknown,
    ) {
      return this.service.remove(id, parseIfMatch(version));
    }
  }

  // Distinct names make Nest's startup route logs and errors easier to read.
  Object.defineProperty(ResourceController, 'name', {
    value: `CrudController(${name})`,
  });
  return ResourceController;
}
