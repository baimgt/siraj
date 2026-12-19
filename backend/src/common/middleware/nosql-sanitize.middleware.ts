import { BadRequestException, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/**
 * Recursively detects MongoDB operator keys ($gt, $ne, $where, etc.),
 * dotted paths, and prototype-pollution keys (PRD §8.1 #11 & §8.13).
 */
export function findUnsafeNoSqlKey(value: unknown, path = ''): string | null {
  if (value === null || value === undefined || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findUnsafeNoSqlKey(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }

  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) {
      return path ? `${path}.${key}` : key;
    }
    const child = (value as Record<string, unknown>)[key];
    const hit = findUnsafeNoSqlKey(child, path ? `${path}.${key}` : key);
    if (hit) return hit;
  }

  return null;
}

@Injectable()
export class NoSqlSanitizeMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const targets: Array<{ name: string; data: unknown }> = [
      { name: 'body', data: req.body },
      { name: 'query', data: req.query },
      { name: 'params', data: req.params },
    ];

    for (const target of targets) {
      const unsafeKey = findUnsafeNoSqlKey(target.data);
      if (unsafeKey) {
        throw new BadRequestException(
          'Permintaan ditolak karena mengandung karakter atau struktur input yang tidak diizinkan.',
        );
      }
    }

    next();
  }
}
