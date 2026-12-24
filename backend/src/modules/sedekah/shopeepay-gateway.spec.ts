import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { ShopeePayGatewayService } from './shopeepay-gateway.service';
import { SedekahService } from './sedekah.service';
import {
  buildDynamicQris,
  crc16CcittFalse,
  extractQrisMerchantName,
  isValidStaticQris,
} from './qris-emvco.util';
import { SecuritySeverity } from '../security/schemas/security-event.schema';

function makeGatewayConfig(overrides: Record<string, unknown> = {}): ConfigService {
  const map: Record<string, unknown> = {
    'payment.provider': 'shopeepay_gateway',
    'payment.shopeePayGatewayUrl': 'https://qris.example.com',
    'payment.shopeePayGatewayApiKey': 'server-only-secret-key',
    'payment.shopeePayGatewayTimeoutMs': 5000,
    'payment.shopeePayExpiryMinutes': 15,
    ...overrides,
  };
  return { get: (k: string) => map[k] } as unknown as ConfigService;
}

describe('ShopeePayGatewayService & Sedekah QRIS Security Suite', () => {
  describe('ShopeePayGatewayService', () => {
    it('rewrites localhost/proxy /qr/:id URLs to the configured HTTPS gateway origin and rejects foreign origins', () => {
      const gateway = new ShopeePayGatewayService(makeGatewayConfig());
      expect(gateway.isConfigured()).toBe(true);
      expect(gateway.sanitizeQrisUrl('http://localhost:3001/qr/f3f050d4')).toBe(
        'https://qris.example.com/qr/f3f050d4',
      );
      expect(gateway.sanitizeQrisUrl('/qr/abc_123-XYZ')).toBe(
        'https://qris.example.com/qr/abc_123-XYZ',
      );
      expect(gateway.sanitizeQrisUrl('https://evil.example.org/phish')).toBeNull();
    });

    it('reports unconfigured when provider is webhook or missing key/url', () => {
      expect(
        new ShopeePayGatewayService(makeGatewayConfig({ 'payment.provider': 'webhook' })).isConfigured(),
      ).toBe(false);
      expect(
        new ShopeePayGatewayService(
          makeGatewayConfig({ 'payment.shopeePayGatewayApiKey': '' }),
        ).isConfigured(),
      ).toBe(false);
    });
  });

  describe('SedekahService ShopeePay QRIS Flow', () => {
    it('allocates a unique code and releases activeAmountLock if gateway createQris fails', async () => {
      const userId = new Types.ObjectId().toString();
      const campaignId = new Types.ObjectId();
      const donationId = new Types.ObjectId();

      const campaignModel = {
        findOne: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({
            _id: campaignId,
            slug: 'air-bersih-masjid-nusantara',
            title: 'Air Bersih Masjid',
            status: 'active',
          }),
        }),
      };

      const updateManyExec = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});
      const updateOneExec = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});
      let createdDoc: Record<string, unknown> | null = null;

      const donationModel = {
        updateMany: jest.fn().mockReturnValue({ exec: updateManyExec }),
        updateOne: jest.fn().mockReturnValue({ exec: updateOneExec }),
        create: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(async (doc) => {
          createdDoc = doc as Record<string, unknown>;
          return {
            _id: donationId,
            ...(doc as Record<string, unknown>),
            save: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
          };
        }),
      };

      const failingGateway = {
        isConfigured: () => true,
        expiryMinutes: 15,
        createQris: jest
          .fn<() => Promise<never>>()
          .mockRejectedValue(new ServiceUnavailableException('QRIS sibuk')),
      };

      const service = new SedekahService(
        campaignModel as never,
        donationModel as never,
        {} as never,
        makeGatewayConfig(),
        { record: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}) } as never,
        { recordEvent: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}) } as never,
        { notifyUser: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}) } as never,
        failingGateway as never,
      );

      await expect(
        service.createDonationIntent(
          userId,
          'user',
          { campaignSlug: 'air-bersih-masjid-nusantara', amountIdr: 25_000 },
          {},
        ),
      ).rejects.toThrow(ServiceUnavailableException);

      // Unique code 1..999 added to payable amount and lock released on failure
      const created = createdDoc as unknown as {
        baseAmountIdr: number;
        uniqueCode: number;
        amountIdr: number;
        activeAmountLock: string;
      };
      expect(created.baseAmountIdr).toBe(25_000);
      expect(created.uniqueCode).toBeGreaterThanOrEqual(1);
      expect(created.uniqueCode).toBeLessThanOrEqual(999);
      expect(created.amountIdr).toBe(25_000 + created.uniqueCode);
      expect(created.activeAmountLock).toBe(String(created.amountIdr));
      expect(donationModel.updateOne).toHaveBeenCalledWith(
        { _id: donationId, paymentStatus: 'pending' },
        { $set: { paymentStatus: 'failed', activeAmountLock: null } },
      );
    });

    it('blocks cross-user check-payment, rejects amount mismatch, rejects reused transactionId, and settles valid payment once', async () => {
      const ownerId = new Types.ObjectId();
      const attackerId = new Types.ObjectId();
      const campaignId = new Types.ObjectId();
      const donationId = new Types.ObjectId();

      const baseDonation = {
        _id: donationId,
        paymentReference: 'SDK-QRIS-001',
        userId: ownerId,
        campaignId,
        campaignTitle: 'Air Bersih Masjid',
        baseAmountIdr: 25_000,
        uniqueCode: 347,
        amountIdr: 25_347,
        paymentProvider: 'shopeepay_gateway' as const,
        paymentStatus: 'pending' as const,
        disbursementStatus: 'awaiting_payment' as const,
        paymentExpiresAt: new Date(Date.now() + 10 * 60_000),
        paymentStartUnix: Math.floor(Date.now() / 1000) - 30,
        providerTransactionId: null as string | null,
        providerIssuer: null as string | null,
        paidAt: null as Date | null,
      };

      const securityService = {
        recordEvent: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const auditService = {
        record: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const notificationsService = {
        notifyUser: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const campaignModel = {
        updateOne: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
        }),
      };

      const donationModel = {
        findById: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<typeof baseDonation>>().mockResolvedValue(baseDonation),
        }),
        findOneAndUpdate: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({
            ...baseDonation,
            paymentStatus: 'verified_paid',
            disbursementStatus: 'awaiting_disbursement',
            providerTransactionId: 'TX-SHOPEE-777',
            providerIssuer: 'Seabank',
            paidAt: new Date(),
          }),
        }),
      };

      const paymentEventCreate = jest
        .fn<(...args: unknown[]) => Promise<Record<string, unknown>>>()
        .mockResolvedValue({});
      const paymentEventModel = { create: paymentEventCreate };

      const gateway = {
        isConfigured: () => true,
        expiryMinutes: 15,
        checkPayment: jest.fn<
          () => Promise<{
            paid: boolean;
            transaction?: {
              transactionId: string;
              amount: number;
              status: string;
              time: string | null;
              issuer: string | null;
            };
          }>
        >(),
      };

      const service = new SedekahService(
        campaignModel as never,
        donationModel as never,
        paymentEventModel as never,
        makeGatewayConfig(),
        auditService as never,
        securityService as never,
        notificationsService as never,
        gateway as never,
      );

      // 1) Cross-user attempt blocked
      await expect(
        service.checkShopeePayDonationPayment(attackerId.toString(), 'user', donationId.toString(), {}),
      ).rejects.toThrow(ForbiddenException);
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.High,
          eventType: 'UNAUTHORIZED_ACCESS',
        }),
      );

      // 2) Amount mismatch rejected + Critical alert
      gateway.checkPayment.mockResolvedValueOnce({
        paid: true,
        transaction: {
          transactionId: 'TX-BAD-AMT',
          amount: 1000,
          status: 'success',
          time: null,
          issuer: 'OVO',
        },
      });
      await expect(
        service.checkShopeePayDonationPayment(ownerId.toString(), 'user', donationId.toString(), {}),
      ).rejects.toThrow(BadRequestException);
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.Critical,
          eventType: 'PAYMENT_AMOUNT_MISMATCH',
        }),
      );

      // 3) Duplicate transactionId already claimed by another donation -> rejected
      gateway.checkPayment.mockResolvedValueOnce({
        paid: true,
        transaction: {
          transactionId: 'TX-REUSED-999',
          amount: 25_347,
          status: 'success',
          time: null,
          issuer: 'DANA',
        },
      });
      paymentEventCreate.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 11000 }));
      const dupResult = await service.checkShopeePayDonationPayment(
        ownerId.toString(),
        'user',
        donationId.toString(),
        {},
      );
      expect(dupResult.paid).toBe(false);
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({ eventType: 'DUPLICATE_PAYMENT_WEBHOOK_REJECTED' }),
      );

      // 4) Valid exact-amount transaction settles donation atomically & increments campaign total
      gateway.checkPayment.mockResolvedValueOnce({
        paid: true,
        transaction: {
          transactionId: 'TX-SHOPEE-777',
          amount: 25_347,
          status: 'success',
          time: '2026-12-24 13:55:00',
          issuer: 'Seabank',
        },
      });
      paymentEventCreate.mockResolvedValueOnce({});
      const paidResult = await service.checkShopeePayDonationPayment(
        ownerId.toString(),
        'user',
        donationId.toString(),
        {},
      );
      expect(paidResult.paid).toBe(true);
      expect(paidResult.paymentStatus).toBe('verified_paid');
      expect(paidResult.providerIssuer).toBe('Seabank');
      expect(campaignModel.updateOne).toHaveBeenCalledWith(
        { _id: campaignId },
        { $inc: { collectedAmountIdr: 25_347, donorsCount: 1 } },
      );
      expect(paymentEventCreate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          providerEventId: 'shopeepay:TX-SHOPEE-777',
          paymentReference: 'SDK-QRIS-001',
          verifiedAmountIdr: 25_347,
          eventStatus: 'paid',
        }),
      );
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DONATION_PAYMENT_STATUS_VERIFIED',
          actorId: 'shopeepay-gateway-poll',
        }),
      );
    });
  });

  describe('EMVCo Dynamic QRIS & X-Shopee-Token Support', () => {
    it('converts a valid static QRIS string into a dynamic QRIS with exact amount & valid CRC-16', () => {
      const baseWithoutCrc =
        '0002010102115204599953033605802ID5912SIRAJ TEST  6007JAKARTA6304';
      const sampleStatic = `${baseWithoutCrc}${crc16CcittFalse(baseWithoutCrc)}`;

      expect(isValidStaticQris(sampleStatic)).toBe(true);
      expect(isValidStaticQris(`${sampleStatic.slice(0, -1)}0`)).toBe(false);
      expect(extractQrisMerchantName(sampleStatic)).toBe('SIRAJ TEST');

      const dynamic = buildDynamicQris(sampleStatic, 25_347);
      expect(isValidStaticQris(dynamic)).toBe(true);
      expect(dynamic).toContain('010212'); // Dynamic indicator
      expect(dynamic).toContain('540525347'); // Exact amount tag
      expect(dynamic.indexOf('540525347')).toBeLessThan(dynamic.indexOf('5802ID'));
    });

    it('generates local dynamic QRIS when QRIS_STATIC is set even without gateway URL', async () => {
      const baseWithoutCrc = '0002010102115204599953033605802ID5910WARUNG OK 6007BANDUNG6304';
      const sampleStatic = `${baseWithoutCrc}${crc16CcittFalse(baseWithoutCrc)}`;
      const gateway = new ShopeePayGatewayService(
        makeGatewayConfig({
          'payment.provider': 'webhook',
          'payment.shopeePayGatewayUrl': '',
          'payment.shopeePayGatewayApiKey': '',
          'payment.qrisStatic': sampleStatic,
        }),
      );

      expect(gateway.isConfigured()).toBe(false);
      expect(gateway.hasStaticQris()).toBe(true);
      expect(gateway.canGenerateQris()).toBe(true);

      const res = await gateway.createQris(50_123);
      expect(res.qrisUrl).toBeNull();
      expect(res.qrisPayload).toBeTruthy();
      expect(res.qrisPayload).toContain('540550123');
      expect(res.merchantName).toBe('WARUNG OK');
    });

    it('sends X-Shopee-Token header when SHOPEE_TOKEN is configured', async () => {
      const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, paid: false }),
      } as unknown as Response);

      try {
        const gateway = new ShopeePayGatewayService(
          makeGatewayConfig({ 'payment.shopeeToken': 'B:test-merchant-token' }),
        );
        await gateway.checkPayment(25_123, 1700000000);
        expect(fetchSpy).toHaveBeenCalledWith(
          'https://qris.example.com/check-payment',
          expect.objectContaining({
            headers: expect.objectContaining({
              'X-API-Key': 'server-only-secret-key',
              'X-Shopee-Token': 'B:test-merchant-token',
            }),
          }),
        );
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('calibrates clock offset from gateway Date header and retries once on future startTime 400 error', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const gwNowSec = nowSec - 3600; // Simulate PC clock 1 hour fast
      const gwDateHeader = new Date(gwNowSec * 1000).toUTCString();

      const fetchSpy = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          headers: new Headers({ date: gwDateHeader }),
          json: async () => ({
            success: false,
            error: 'start time must be before end time',
          }),
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ date: gwDateHeader }),
          json: async () => ({ success: true, paid: false }),
        } as unknown as Response);

      try {
        const gateway = new ShopeePayGatewayService(makeGatewayConfig());
        const res = await gateway.checkPayment(25_123, nowSec - 60);
        expect(res.paid).toBe(false);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        const retryBody = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body)) as {
          startTime: number;
        };
        expect(retryBody.startTime).toBeLessThan(gwNowSec);
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });
});
