import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import { computeHmacSha256, timingSafeEqualHex } from './crypto.util';

/**
 * File Upload Security & Signed Private Storage Utility (PRD §8.16)
 * - Strict MIME allowlist (blocks SVG, HTML, JS, executables)
 * - File size cap
 * - Magic-byte / binary signature verification (blocks disguised/spoofed files)
 * - Path traversal prevention
 * - Time-limited HMAC-SHA256 signed URLs for private storage access
 */

export const ALLOWED_UPLOAD_TYPES = {
  'image/jpeg': { ext: '.jpg', maxBytes: 5 * 1024 * 1024 },
  'image/png': { ext: '.png', maxBytes: 5 * 1024 * 1024 },
  'image/webp': { ext: '.webp', maxBytes: 5 * 1024 * 1024 },
  'application/pdf': { ext: '.pdf', maxBytes: 10 * 1024 * 1024 },
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_UPLOAD_TYPES;

export function matchesMagicBytes(mime: AllowedMimeType, buffer: Buffer): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (mime) {
    case 'image/jpeg':
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      // RIFF....WEBP
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      // %PDF-
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

export function sanitizeUploadFilename(originalName: string): string {
  if (!originalName || originalName.includes('\0')) {
    throw new BadRequestException('Nama file tidak valid.');
  }
  if (
    originalName.includes('..') ||
    originalName.includes('/') ||
    originalName.includes('\\') ||
    /^[a-zA-Z]:/.test(originalName)
  ) {
    throw new BadRequestException('Nama file ditolak karena terindikasi path traversal.');
  }
  const base = path.basename(originalName);
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  if (!cleaned || cleaned.startsWith('.')) {
    throw new BadRequestException('Nama file tidak valid setelah sanitasi.');
  }
  return cleaned;
}

export function validateUploadedFile(input: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): { safeName: string; mimeType: AllowedMimeType; sizeBytes: number } {
  const safeName = sanitizeUploadFilename(input.originalName);

  if (!(input.mimeType in ALLOWED_UPLOAD_TYPES)) {
    throw new BadRequestException(
      `Jenis file "${input.mimeType}" tidak diizinkan. Hanya JPEG, PNG, WebP, dan PDF yang diperbolehkan.`,
    );
  }

  const mimeType = input.mimeType as AllowedMimeType;
  const spec = ALLOWED_UPLOAD_TYPES[mimeType];

  if (!input.buffer || input.buffer.length === 0) {
    throw new BadRequestException('File kosong tidak dapat diunggah.');
  }
  if (input.buffer.length > spec.maxBytes) {
    throw new BadRequestException(
      `Ukuran file melebihi batas maksimal (${Math.round(spec.maxBytes / (1024 * 1024))} MB).`,
    );
  }

  if (!matchesMagicBytes(mimeType, input.buffer)) {
    throw new BadRequestException(
      'Tanda tangan biner (file signature) tidak sesuai dengan tipe MIME yang diklaim. Unggahan ditolak.',
    );
  }

  return { safeName, mimeType, sizeBytes: input.buffer.length };
}

export function signPrivateFileAccess(params: {
  storageKey: string;
  ownerUserId: string;
  expiresAtUnix: number;
  secret: string;
}): string {
  const payload = `${params.storageKey}|${params.ownerUserId}|${params.expiresAtUnix}`;
  return computeHmacSha256(params.secret, payload);
}

export function verifyPrivateFileAccess(params: {
  storageKey: string;
  ownerUserId: string;
  expiresAtUnix: number;
  signature: string;
  secret: string;
  nowUnix?: number;
}): boolean {
  const now = params.nowUnix ?? Math.floor(Date.now() / 1000);
  if (params.expiresAtUnix < now) return false;
  if (!/^[0-9a-f]{64}$/i.test(params.signature)) return false;
  const expected = signPrivateFileAccess({
    storageKey: params.storageKey,
    ownerUserId: params.ownerUserId,
    expiresAtUnix: params.expiresAtUnix,
    secret: params.secret,
  });
  return timingSafeEqualHex(expected, params.signature.toLowerCase());
}
