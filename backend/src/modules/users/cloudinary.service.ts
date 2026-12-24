import * as crypto from 'crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Signed Cloudinary REST API client (zero external SDK dependency).
 * Uses SHA-1 server-side upload/destroy signatures so credentials NEVER leave the backend.
 */
@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {}

  private clean(val?: string): string {
    return (val || '').trim().replace(/^["']|["']$/g, '').trim();
  }

  private get cloudName(): string {
    return this.clean(this.configService.get<string>('cloudinary.cloudName'));
  }

  private get apiKey(): string {
    return this.clean(this.configService.get<string>('cloudinary.apiKey'));
  }

  private get apiSecret(): string {
    return this.clean(this.configService.get<string>('cloudinary.apiSecret'));
  }

  isConfigured(): boolean {
    return Boolean(this.cloudName && this.apiKey && this.apiSecret);
  }

  private signParams(params: Record<string, string>): string {
    const serialized = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return crypto
      .createHash('sha1')
      .update(`${serialized}${this.apiSecret}`, 'utf8')
      .digest('hex');
  }

  private buildAvatarPublicId(userId: string): string {
    const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    return `siraj/avatars/avatar_${safeId}`;
  }

  async uploadAvatar(
    userId: string,
    imageDataUrl: string,
  ): Promise<{ secureUrl: string; publicId: string }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Layanan penyimpanan foto sedang tidak aktif sementara.',
      );
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = `avatar_${userId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const folder = 'siraj/avatars';
    const overwrite = 'true';
    const invalidate = 'true';

    const paramsToSign: Record<string, string> = {
      folder,
      invalidate,
      overwrite,
      public_id: publicId,
      timestamp,
    };
    const signature = this.signParams(paramsToSign);

    const form = new FormData();
    form.append('file', imageDataUrl);
    form.append('api_key', this.apiKey);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('public_id', publicId);
    form.append('overwrite', overwrite);
    form.append('invalidate', invalidate);
    form.append('signature', signature);

    const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/image/upload`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.logger.warn(`Cloudinary upload network error: ${(err as Error).message}`);
      throw new ServiceUnavailableException(
        'Gagal terhubung ke layanan penyimpanan foto. Silakan coba beberapa saat lagi.',
      );
    }

    const body = (await res.json().catch(() => null)) as {
      secure_url?: string;
      public_id?: string;
      error?: { message?: string };
    } | null;

    if (!res.ok || !body?.secure_url) {
      this.logger.warn(
        `Cloudinary upload HTTP ${res.status}: ${body?.error?.message || 'unknown error'}`,
      );
      throw new ServiceUnavailableException(
        'Foto profil gagal diunggah saat ini. Silakan coba beberapa saat lagi.',
      );
    }

    return {
      secureUrl: body.secure_url,
      publicId: body.public_id || `${folder}/${publicId}`,
    };
  }

  async deleteAvatar(userId: string): Promise<void> {
    if (!this.isConfigured()) return;

    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = this.buildAvatarPublicId(userId);
    const invalidate = 'true';
    const signature = this.signParams({
      invalidate,
      public_id: publicId,
      timestamp,
    });

    const form = new FormData();
    form.append('public_id', publicId);
    form.append('invalidate', invalidate);
    form.append('api_key', this.apiKey);
    form.append('timestamp', timestamp);
    form.append('signature', signature);

    const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/image/destroy`;
    try {
      await fetch(url, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      this.logger.warn(`Cloudinary destroy warning: ${(err as Error).message}`);
    }
  }
}
