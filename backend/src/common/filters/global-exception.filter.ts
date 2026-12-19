import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Global Exception Filter (PRD §8.13 & §11.3)
 * - Returns consistent, user-friendly JSON errors with Correlation ID
 * - NEVER exposes stack traces, DB URIs, secrets, tokens, or internal schema details
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { correlationId?: string }>();
    const correlationId = request.correlationId || 'unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.';
    let errorCode = 'INTERNAL_SERVER_ERROR';
    let details: string[] | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
      } else if (res && typeof res === 'object') {
        const resObj = res as Record<string, unknown>;
        if (Array.isArray(resObj.message)) {
          details = resObj.message.map(String);
          message = 'Data yang dikirim tidak valid. Mohon periksa kembali input Anda.';
        } else if (typeof resObj.message === 'string') {
          message = resObj.message;
        }
        if (typeof resObj.error === 'string') {
          errorCode = resObj.error.toUpperCase().replace(/\s+/g, '_');
        }
      }

      if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
        errorCode = 'RATE_LIMIT_EXCEEDED';
        message = 'Terlalu banyak permintaan. Silakan tunggu beberapa saat sebelum mencoba lagi.';
      }
    } else {
      // Log sanitized internal error server-side without leaking to client
      const errName = exception instanceof Error ? exception.name : 'UnknownError';
      const errMsg = exception instanceof Error ? exception.message : String(exception);
      this.logger.error(`[${correlationId}] Unhandled ${errName}: ${errMsg}`);
    }

    response.status(statusCode).json({
      success: false,
      statusCode,
      errorCode,
      message,
      ...(details ? { details } : {}),
      correlationId,
      timestamp: new Date().toISOString(),
    });
  }
}
