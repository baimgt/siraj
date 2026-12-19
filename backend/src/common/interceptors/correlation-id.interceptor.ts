import * as crypto from 'crypto';
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Request, Response } from 'express';

const CORRELATION_HEADER = 'x-correlation-id';
const SAFE_CORRELATION_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Correlation ID Interceptor (PRD §8.9 & §13.6)
 * Guarantees every request & response carries a traceable Correlation ID.
 */
@Injectable()
export class CorrelationIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { correlationId?: string }>();
    const res = http.getResponse<Response>();

    const incoming = req.headers[CORRELATION_HEADER];
    const incomingStr = Array.isArray(incoming) ? incoming[0] : incoming;

    const correlationId =
      incomingStr && SAFE_CORRELATION_PATTERN.test(incomingStr)
        ? incomingStr
        : crypto.randomUUID();

    req.correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);

    return next.handle();
  }
}
