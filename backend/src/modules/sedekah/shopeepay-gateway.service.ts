import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  buildDynamicQris,
  extractQrisMerchantName,
  isValidStaticQris,
} from './qris-emvco.util';

export interface ShopeePayQrisResult {
  qrisUrl: string | null;
  qrisPayload: string | null;
  merchantName: string | null;
  amountIdr: number;
  expiresAt: Date;
  expiresInLabel: string;
}

export interface ShopeePayCheckResult {
  paid: boolean;
  transaction?: {
    transactionId: string;
    amount: number;
    status: string;
    time: string | null;
    issuer: string | null;
  };
}

/**
 * Server-side adapter for an external stateless ShopeePay QRIS API gateway
 * (e.g. self-hosted `shoppepay-api-gateway`).
 *
 * Security invariants:
 * - API key (`X-API-Key`) stays strictly on the backend and is NEVER sent to mobile clients or logs.
 * - Returned `qris_url` is rewritten onto the configured gateway origin to prevent SSRF/open redirects
 *   and fix `localhost` URLs emitted behind reverse proxies (Render / Nginx).
 * - Payment finality is NEVER trusted from client requests; SIRAJ verifies directly with the gateway
 *   and enforces unique `providerEventId` + exact amount matching in MongoDB.
 */
@Injectable()
export class ShopeePayGatewayService {
  private readonly logger = new Logger(ShopeePayGatewayService.name);
  private serverClockOffsetSec = 0;

  constructor(private readonly configService: ConfigService) {}

  private updateClockOffsetFromHeader(dateHeader: string | null): void {
    if (!dateHeader) return;
    const parsedMs = Date.parse(dateHeader);
    if (!Number.isFinite(parsedMs)) return;
    const pcUnix = Math.floor(Date.now() / 1000);
    const gwUnix = Math.floor(parsedMs / 1000);
    const diff = pcUnix - gwUnix;
    // Ignore tiny jitter (<10s); track real skew safely (cap +/- 48h to avoid bogus headers)
    if (Math.abs(diff) >= 10 && Math.abs(diff) <= 48 * 3600) {
      if (Math.abs(diff - this.serverClockOffsetSec) >= 15) {
        this.logger.warn(
          `Calibrated ShopeePay gateway clock offset: ${diff}s (local clock vs gateway UTC).`,
        );
      }
      this.serverClockOffsetSec = diff;
    } else if (Math.abs(diff) < 10) {
      this.serverClockOffsetSec = 0;
    }
  }

  getSyncedNowUnix(): number {
    return Math.floor(Date.now() / 1000) - this.serverClockOffsetSec;
  }

  private get provider(): string {
    return (this.configService.get<string>('payment.provider') || 'webhook').trim().toLowerCase();
  }

  private get baseUrl(): string {
    return (this.configService.get<string>('payment.shopeePayGatewayUrl') || '')
      .trim()
      .replace(/\/+$/, '');
  }

  private get apiKey(): string {
    return (this.configService.get<string>('payment.shopeePayGatewayApiKey') || '').trim();
  }

  private get shopeeToken(): string {
    return (this.configService.get<string>('payment.shopeeToken') || '').trim();
  }

  private get qrisStatic(): string {
    return (this.configService.get<string>('payment.qrisStatic') || '').trim();
  }

  private get timeoutMs(): number {
    const raw = Number(this.configService.get<number>('payment.shopeePayGatewayTimeoutMs') || 8000);
    return Math.min(30000, Math.max(1000, Number.isFinite(raw) ? raw : 8000));
  }

  get expiryMinutes(): number {
    const raw = Number(this.configService.get<number>('payment.shopeePayExpiryMinutes') || 15);
    return Math.min(60, Math.max(5, Number.isFinite(raw) ? raw : 15));
  }

  hasStaticQris(): boolean {
    return isValidStaticQris(this.qrisStatic);
  }

  getMerchantName(): string | null {
    return extractQrisMerchantName(this.qrisStatic);
  }

  isConfigured(): boolean {
    return this.provider === 'shopeepay_gateway' && Boolean(this.baseUrl) && Boolean(this.apiKey);
  }

  canGenerateQris(): boolean {
    return this.isConfigured() || this.hasStaticQris();
  }

  /**
   * Normalizes upstream `qris_url` onto the configured gateway origin so reverse-proxy
   * `http://localhost:3001/qr/:id` values work on mobile devices and untrusted origins are rejected.
   */
  sanitizeQrisUrl(rawUrl: unknown): string | null {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    const trimmed = rawUrl.trim();
    const qrPathMatch = trimmed.match(/\/qr\/([a-zA-Z0-9_-]{1,120})(?:\?.*)?$/);
    if (qrPathMatch) {
      return `${this.baseUrl}/qr/${qrPathMatch[1]}`;
    }
    try {
      const configured = new URL(this.baseUrl);
      const candidate = new URL(trimmed);
      if (candidate.origin === configured.origin) {
        return candidate.toString();
      }
      this.logger.warn('Rejected upstream qris_url with mismatched origin.');
      return null;
    } catch {
      return null;
    }
  }

  private async postJson<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Layanan pembayaran QRIS sedang tidak aktif sementara. Silakan coba beberapa saat lagi.',
      );
    }

    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-API-Key': this.apiKey,
    };
    if (this.shopeeToken) {
      headers['X-Shopee-Token'] = this.shopeeToken;
    }

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      this.logger.warn(`ShopeePay gateway request failed (${endpoint}): ${(err as Error).message}`);
      throw new ServiceUnavailableException(
        'Koneksi ke layanan verifikasi QRIS sedang sibuk atau terganggu. Silakan coba lagi.',
      );
    }

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    this.updateClockOffsetFromHeader(res.headers?.get?.('date') ?? null);

    if (!res.ok) {
      const code =
        typeof body === 'object' && body !== null && 'code' in body
          ? String((body as { code?: unknown }).code)
          : '';
      const errDetail =
        typeof body === 'object' && body !== null
          ? String(
              (body as { error?: unknown; message?: unknown }).error ??
                (body as { message?: unknown }).message ??
                '',
            )
              .trim()
              .slice(0, 120)
          : '';
      this.logger.warn(
        `ShopeePay gateway HTTP ${res.status} on ${endpoint}${code ? ` (code=${code})` : ''}${errDetail ? `: ${errDetail}` : ''}`,
      );
      const err = new ServiceUnavailableException(
        'Layanan pembayaran QRIS sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.',
      );
      (err as unknown as { gatewayStatus?: number; gatewayError?: string }).gatewayStatus = res.status;
      (err as unknown as { gatewayStatus?: number; gatewayError?: string }).gatewayError = errDetail;
      throw err;
    }

    return body as T;
  }

  async createQris(amountIdr: number): Promise<ShopeePayQrisResult> {
    if (!Number.isInteger(amountIdr) || amountIdr < 1000) {
      throw new ServiceUnavailableException('Nominal QRIS tidak valid.');
    }

    const defaultExpiry = new Date(Date.now() + this.expiryMinutes * 60_000);
    const localPayload = this.hasStaticQris()
      ? buildDynamicQris(this.qrisStatic, amountIdr)
      : null;
    const merchantName = this.getMerchantName();

    if (!this.isConfigured()) {
      if (localPayload) {
        return {
          qrisUrl: null,
          qrisPayload: localPayload,
          merchantName,
          amountIdr,
          expiresAt: defaultExpiry,
          expiresInLabel: `${this.expiryMinutes} menit`,
        };
      }
      throw new ServiceUnavailableException(
        'Layanan pembayaran QRIS sedang tidak aktif sementara. Silakan coba beberapa saat lagi.',
      );
    }

    let body: {
      success?: boolean;
      data?: {
        qris_url?: string;
        qris_string?: string;
        qris_payload?: string;
        amount?: number;
        expires_at?: string;
        expires_in?: string;
      };
      message?: string;
    };

    try {
      body = await this.postJson('/create-qris', { amount: amountIdr });
    } catch (err) {
      if (localPayload) {
        this.logger.warn(
          'Gateway /create-qris unavailable; falling back to local EMVCo dynamic QRIS.',
        );
        return {
          qrisUrl: null,
          qrisPayload: localPayload,
          merchantName,
          amountIdr,
          expiresAt: defaultExpiry,
          expiresInLabel: `${this.expiryMinutes} menit`,
        };
      }
      throw err;
    }

    if (!body?.success || !body.data) {
      if (localPayload) {
        this.logger.warn('Gateway /create-qris unsuccessful; using local EMVCo dynamic QRIS.');
        return {
          qrisUrl: null,
          qrisPayload: localPayload,
          merchantName,
          amountIdr,
          expiresAt: defaultExpiry,
          expiresInLabel: `${this.expiryMinutes} menit`,
        };
      }
      this.logger.warn(
        `ShopeePay gateway /create-qris unsuccessful: ${body?.message || 'unknown response'}`,
      );
      throw new ServiceUnavailableException(
        'Gagal membuat kode QRIS saat ini. Silakan coba beberapa saat lagi.',
      );
    }

    let expiresAt = defaultExpiry;
    if (body.data.expires_at) {
      // Gateway may return "YYYY-MM-DD HH:mm:ss" (WIB) or ISO string; keep safe bounds.
      const normalizedIso = body.data.expires_at.includes('T')
        ? body.data.expires_at
        : `${body.data.expires_at.replace(' ', 'T')}+07:00`;
      const parsed = new Date(normalizedIso);
      if (
        Number.isFinite(parsed.getTime()) &&
        parsed.getTime() > Date.now() + 60_000 &&
        parsed.getTime() <= Date.now() + 2 * 60 * 60_000
      ) {
        expiresAt = parsed;
      }
    }

    const qrisUrl = this.sanitizeQrisUrl(body.data.qris_url);
    const upstreamPayload =
      typeof body.data.qris_string === 'string' && body.data.qris_string.startsWith('000201')
        ? body.data.qris_string
        : typeof body.data.qris_payload === 'string' && body.data.qris_payload.startsWith('000201')
          ? body.data.qris_payload
          : null;
    const finalPayload = localPayload || upstreamPayload;

    if (!qrisUrl && !finalPayload) {
      this.logger.warn('ShopeePay gateway returned missing or unsafe qris_url.');
      throw new ServiceUnavailableException(
        'Kode QRIS tidak dapat dimuat saat ini. Silakan coba beberapa saat lagi.',
      );
    }

    return {
      qrisUrl,
      qrisPayload: finalPayload,
      merchantName,
      amountIdr,
      expiresAt,
      expiresInLabel:
        typeof body.data.expires_in === 'string' && body.data.expires_in.trim()
          ? body.data.expires_in.trim().slice(0, 40)
          : `${this.expiryMinutes} menit`,
    };
  }

  async checkPayment(amountIdr: number, startTimeUnix: number): Promise<ShopeePayCheckResult> {
    let safeStartTime = Math.max(0, Math.floor(startTimeUnix));
    if (this.serverClockOffsetSec !== 0) {
      const syncedNow = this.getSyncedNowUnix();
      if (safeStartTime > syncedNow - 30) {
        safeStartTime = Math.max(0, Math.min(safeStartTime - this.serverClockOffsetSec, syncedNow - 60));
      }
    }

    type CheckPayload = {
      success?: boolean;
      paid?: boolean;
      code?: string | number;
      message?: string;
      transaction?: {
        transactionId?: string | number;
        amount?: number | string;
        status?: string;
        time?: string;
        issuer?: string;
      };
    };

    let body: CheckPayload;
    try {
      body = await this.postJson<CheckPayload>('/check-payment', {
        amount: amountIdr,
        startTime: safeStartTime,
      });
    } catch (err) {
      const meta = err as { gatewayStatus?: number; gatewayError?: string };
      if (
        meta.gatewayStatus === 400 &&
        /start\s*time.*end\s*time/i.test(meta.gatewayError || '')
      ) {
        const syncedNow = this.getSyncedNowUnix();
        const correctedStart =
          safeStartTime > syncedNow
            ? Math.max(0, Math.min(safeStartTime - this.serverClockOffsetSec, syncedNow - 60))
            : Math.max(0, syncedNow - (this.expiryMinutes + 5) * 60);
        this.logger.warn(
          `Retrying /check-payment with gateway-synced startTime (${correctedStart} vs ${safeStartTime}).`,
        );
        body = await this.postJson<CheckPayload>('/check-payment', {
          amount: amountIdr,
          startTime: correctedStart,
        });
      } else {
        throw err;
      }
    }

    if (String(body?.code || '') === '200020') {
      this.logger.error('ShopeePay gateway reported expired/invalid upstream merchant token (200020).');
      throw new ServiceUnavailableException(
        'Layanan verifikasi QRIS sedang dalam pemeliharaan. Donasi Anda tetap tercatat dan dapat dicek ulang nanti.',
      );
    }

    if (!body?.success) {
      this.logger.warn(
        `ShopeePay gateway /check-payment unsuccessful: ${body?.message || 'unknown response'}`,
      );
      throw new ServiceUnavailableException(
        'Belum dapat memverifikasi pembayaran saat ini. Silakan coba beberapa saat lagi.',
      );
    }

    if (!body.paid || !body.transaction) {
      return { paid: false };
    }

    const tx = body.transaction;
    const transactionId = String(tx.transactionId ?? '').trim();
    const amount = Number(tx.amount);
    const status = String(tx.status ?? '').trim().toLowerCase();

    if (!transactionId || !Number.isFinite(amount) || amount <= 0) {
      this.logger.warn('ShopeePay gateway returned incomplete transaction payload.');
      return { paid: false };
    }

    return {
      paid: true,
      transaction: {
        transactionId: transactionId.slice(0, 120),
        amount: Math.round(amount),
        status: status || 'success',
        time: typeof tx.time === 'string' ? tx.time.slice(0, 40) : null,
        issuer: typeof tx.issuer === 'string' && tx.issuer.trim() ? tx.issuer.trim().slice(0, 80) : null,
      },
    };
  }
}
