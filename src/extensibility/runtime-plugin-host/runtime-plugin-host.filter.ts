import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { PluginErrorCode, PluginHostError } from './runtime-plugin.contract';

const HTTP_STATUS: Record<PluginErrorCode, HttpStatus> = {
  PLUGIN_NOT_FOUND: HttpStatus.NOT_FOUND,
  PLUGIN_UNAVAILABLE: HttpStatus.CONFLICT,
  TRANSITION_CONFLICT: HttpStatus.CONFLICT,
  HOST_CLOSING: HttpStatus.SERVICE_UNAVAILABLE,
  ACTIVATION_FAILED: HttpStatus.SERVICE_UNAVAILABLE,
  DEACTIVATION_FAILED: HttpStatus.SERVICE_UNAVAILABLE,
  EXECUTION_FAILED: HttpStatus.BAD_GATEWAY,
};

@Catch(PluginHostError)
export class RuntimePluginErrorFilter implements ExceptionFilter<PluginHostError> {
  catch(error: PluginHostError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HTTP_STATUS[error.code])
      .json({
        code: error.code,
        pluginId: error.pluginId,
      });
  }
}
