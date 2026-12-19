import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENT_KEY = 'siraj_idempotent';

export interface IdempotentOptions {
  required?: boolean;
  ttlSeconds?: number;
}

export const Idempotent = (options: IdempotentOptions = { required: true, ttlSeconds: 86400 }) =>
  SetMetadata(IDEMPOTENT_KEY, options);
