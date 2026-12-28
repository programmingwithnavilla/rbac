import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { CrudError, CrudErrorCode } from './crud.contract';

const HTTP_STATUS: Record<CrudErrorCode, HttpStatus> = {
  INVALID_INPUT: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  PRECONDITION_REQUIRED: HttpStatus.PRECONDITION_REQUIRED,
  STALE_VERSION: HttpStatus.PRECONDITION_FAILED,
  DUPLICATE_ID: HttpStatus.CONFLICT,
};

@Catch(CrudError)
export class CrudErrorFilter implements ExceptionFilter<CrudError> {
  catch(error: CrudError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HTTP_STATUS[error.code])
      .json({
        code: error.code,
        message: error.message,
      });
  }
}
