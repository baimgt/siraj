import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { from, Observable, of } from 'rxjs';
import { catchError, mergeMap, switchMap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { IDEMPOTENT_KEY, IdempotentOptions } from '../decorators/idempotent.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import {
  IdempotencyRecord,
  IdempotencyRecordDocument,
} from '../schemas/idempotency-record.schema';
import { canonicalStringify, sha256Hex } from '../utils/crypto.util';

const KEY_PATTERN = /^[a-zA-Z0-9_.:-]{8,128}$/;

/**
 * Idempotency Interceptor (PRD §8.8)
 * Prevents duplicate creation of donations, ledger transactions, rewards, or reports
 * when clients retry requests due to flaky mobile networks or replay attempts.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(IdempotencyRecord.name)
    private readonly idempotencyModel: Model<IdempotencyRecordDocument>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<IdempotentOptions | undefined>(
      IDEMPOTENT_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthenticatedUser }>();
    const res = http.getResponse<Response>();

    const rawKey = req.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;

    if (!key) {
      if (options.required !== false) {
        throw new BadRequestException(
          'Header Idempotency-Key wajib disertakan untuk operasi sensitif ini.',
        );
      }
      return next.handle();
    }

    if (!KEY_PATTERN.test(key)) {
      throw new BadRequestException(
        'Format Idempotency-Key tidak valid (gunakan 8-128 karakter alfanumerik/UUID).',
      );
    }

    const actorScope = req.user?.sub || req.ip || 'anonymous';
    const method = req.method.toUpperCase();
    const path = req.baseUrl + req.path;
    const requestHash = sha256Hex(canonicalStringify({ body: req.body, query: req.query }));
    const ttlSeconds = options.ttlSeconds ?? 86400;

    return from(this.acquireLock(key, actorScope, method, path, requestHash, ttlSeconds)).pipe(
      switchMap((existing) => {
        if (existing) {
          res.setHeader('X-Idempotent-Replayed', 'true');
          if (existing.responseStatus) {
            res.status(existing.responseStatus);
          }
          return of(existing.responseBody);
        }

        return next.handle().pipe(
          mergeMap(async (responseBody) => {
            await this.idempotencyModel.updateOne(
              { key, actorScope, method, path },
              {
                $set: {
                  state: 'completed',
                  responseStatus: res.statusCode || 200,
                  responseBody: responseBody as Record<string, unknown>,
                },
              },
            );
            return responseBody;
          }),
          catchError((err) => {
            // Release lock on failure so the client can safely retry
            return from(
              this.idempotencyModel.deleteOne({ key, actorScope, method, path, state: 'processing' }),
            ).pipe(
              switchMap(() => {
                throw err;
              }),
            );
          }),
        );
      }),
    );
  }

  private async acquireLock(
    key: string,
    actorScope: string,
    method: string,
    path: string,
    requestHash: string,
    ttlSeconds: number,
  ): Promise<IdempotencyRecordDocument | null> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    try {
      await this.idempotencyModel.create({
        key,
        actorScope,
        method,
        path,
        requestHash,
        state: 'processing',
        expiresAt,
      });
      return null;
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code !== 11000) throw err;

      const existing = await this.idempotencyModel.findOne({ key, actorScope, method, path }).exec();
      if (!existing) {
        throw new ConflictException('Permintaan duplikat sedang diproses. Silakan coba lagi.');
      }
      if (existing.requestHash !== requestHash) {
        throw new ConflictException(
          'Idempotency-Key telah digunakan sebelumnya dengan payload permintaan yang berbeda.',
        );
      }
      if (existing.state === 'processing') {
        throw new ConflictException(
          'Permintaan dengan Idempotency-Key ini sedang diproses. Mohon tunggu.',
        );
      }
      return existing;
    }
  }
}
