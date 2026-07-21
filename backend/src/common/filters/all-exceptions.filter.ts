import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Error';
    const extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        message = (obj.message as string | string[]) || message;
        error = (obj.error as string) || exception.name;
        // 透传业务附加字段（如 needAgreement）
        for (const [k, v] of Object.entries(obj)) {
          if (['message', 'error', 'statusCode'].includes(k)) continue;
          extra[k] = v;
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      this.logger.error(exception.stack);
    }

    // OpenAI 兼容错误格式（/v1 路径）
    if (request.path.startsWith('/v1')) {
      // 业务已按 { error: { message, type, code } } 抛出时直接透传
      if (
        exception instanceof HttpException &&
        typeof exception.getResponse() === 'object' &&
        exception.getResponse() !== null &&
        'error' in (exception.getResponse() as object) &&
        typeof (exception.getResponse() as { error: unknown }).error === 'object'
      ) {
        response.status(status).json(exception.getResponse());
        return;
      }
      const codeMap: Record<number, string> = {
        401: 'invalid_api_key',
        402: 'insufficient_credit',
        403: 'permission_denied',
        404: 'not_found',
        429: 'rate_limit',
        500: 'model_error',
        502: 'upstream_error',
        503: 'model_unavailable',
        504: 'model_timeout',
      };
      const msg = Array.isArray(message) ? message.join('; ') : message;
      response.status(status).json({
        error: {
          code: codeMap[status] || error || `http_${status}`,
          message: msg,
          type: error,
        },
      });
      return;
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
      ...extra,
    });
  }
}