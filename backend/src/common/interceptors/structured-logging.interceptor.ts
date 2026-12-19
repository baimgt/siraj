import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

/**
 * Structured JSON Observability Logger (PRD §13.6)
 * Logs method, sanitized path, HTTP status, latency (ms), role, and Correlation ID.
 * NEVER logs request bodies, Authorization headers, tokens, or PII.
 */
@Injectable()
export class StructuredLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (process.env.NODE_ENV === 'test') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<
      Request & { correlationId?: string; user?: AuthenticatedUser }
    >();
    const res = http.getResponse<Response>();
    const start = Date.now();

    const logEntry = (statusCode: number, errorName?: string) => {
      const record = {
        event: 'http_request',
        timestamp: new Date().toISOString(),
        correlationId: req.correlationId || 'unknown',
        method: req.method,
        path: req.originalUrl?.split('?')[0] || req.path,
        statusCode,
        latencyMs: Date.now() - start,
        actorRole: req.user?.role || 'guest',
        ...(errorName ? { errorName } : {}),
      };
      const line = JSON.stringify(record);
      if (statusCode >= 500) this.logger.error(line);
      else if (statusCode >= 400) this.logger.warn(line);
      else this.logger.log(line);
    };

    return next.handle().pipe(
      tap({
        next: () => logEntry(res.statusCode || 200),
        error: (err: { getStatus?: () => number; name?: string }) =>
          logEntry(err?.getStatus ? err.getStatus() : 500, err?.name),
      }),
    );
  }
}
