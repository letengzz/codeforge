import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

function extractMessage(raw: string | object): string {
  if (typeof raw === 'string') return raw;

  const candidate = raw as { message?: unknown };
  if (Array.isArray(candidate.message)) {
    return candidate.message.map((item) => String(item)).join('; ');
  }
  if (typeof candidate.message === 'string') {
    return candidate.message;
  }
  return '请求失败';
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const path = request.originalUrl ?? request.url;

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const raw = exception instanceof HttpException ? exception.getResponse() : '服务器内部错误';

    const message = typeof raw === 'string' ? raw : extractMessage(raw as object);

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} ${status}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      code: status,
      message,
      data: null,
      timestamp: Date.now(),
      path,
    });
  }
}
