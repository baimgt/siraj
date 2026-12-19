import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import {
  signPrivateFileAccess,
  validateUploadedFile,
  verifyPrivateFileAccess,
} from './common/utils/file-security.util';
import { AdminApprovalsService } from './modules/integrity/admin-approvals.service';
import { ApprovalActionType } from './modules/integrity/schemas/admin-approval.schema';
import { IntegrityMonitorService } from './modules/integrity/integrity-monitor.service';
import { SecuritySeverity } from './modules/security/schemas/security-event.schema';
import { TransactionType } from './modules/accounting/schemas/transaction.schema';

describe('SIRAJ Phase 3 -- Security Hardening, Dual Approval & Continuous Integrity Suite', () => {
  describe('1. File Upload Security (PRD §8.16)', () => {
    const validPngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validPdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf8');
    const disguisedScriptBuffer = Buffer.from('<script>alert("xss")</script>', 'utf8');

    it('accepts genuine PNG and PDF files matching MIME and magic bytes', () => {
      const png = validateUploadedFile({
        originalName: 'bukti-sedekah.png',
        mimeType: 'image/png',
        buffer: validPngBuffer,
      });
      expect(png.safeName).toBe('bukti-sedekah.png');
      expect(png.mimeType).toBe('image/png');

      const pdf = validateUploadedFile({
        originalName: 'laporan-wakaf.pdf',
        mimeType: 'application/pdf',
        buffer: validPdfBuffer,
      });
      expect(pdf.mimeType).toBe('application/pdf');
    });

    it('rejects disguised HTML/script files spoofing image/jpeg, SVG XSS, and path traversal', () => {
      // Spoofed magic bytes
      expect(() =>
        validateUploadedFile({
          originalName: 'photo.jpg',
          mimeType: 'image/jpeg',
          buffer: disguisedScriptBuffer,
        }),
      ).toThrow(BadRequestException);

      // Disallowed MIME (SVG XSS vector)
      expect(() =>
        validateUploadedFile({
          originalName: 'icon.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from('<svg onload=alert(1)></svg>'),
        }),
      ).toThrow(BadRequestException);

      // Path traversal attempt
      expect(() =>
        validateUploadedFile({
          originalName: '../../etc/passwd.png',
          mimeType: 'image/png',
          buffer: validPngBuffer,
        }),
      ).toThrow(BadRequestException);
    });

    it('generates and verifies time-limited HMAC signed URLs and rejects expired/tampered links', () => {
      const secret = 'signed-private-storage-hmac-secret-key-32chars!';
      const now = 1_800_000_000;
      const sig = signPrivateFileAccess({
        storageKey: 'private/user-1/proof.png',
        ownerUserId: 'user-1',
        expiresAtUnix: now + 300,
        secret,
      });

      expect(
        verifyPrivateFileAccess({
          storageKey: 'private/user-1/proof.png',
          ownerUserId: 'user-1',
          expiresAtUnix: now + 300,
          signature: sig,
          secret,
          nowUnix: now + 60,
        }),
      ).toBe(true);

      // Expired link rejected
      expect(
        verifyPrivateFileAccess({
          storageKey: 'private/user-1/proof.png',
          ownerUserId: 'user-1',
          expiresAtUnix: now + 300,
          signature: sig,
          secret,
          nowUnix: now + 301,
        }),
      ).toBe(false);

      // Cross-user access attempt rejected
      expect(
        verifyPrivateFileAccess({
          storageKey: 'private/user-1/proof.png',
          ownerUserId: 'user-2',
          expiresAtUnix: now + 300,
          signature: sig,
          secret,
          nowUnix: now + 60,
        }),
      ).toBe(false);
    });
  });

  describe('2. Admin Dual Approval (Maker-Checker / Four-Eyes — PRD §8.14)', () => {
    it('blocks self-approval by the proposer and applies versioned config only upon second admin approval', async () => {
      const approvalId = new Types.ObjectId();
      const pendingDoc = {
        _id: approvalId,
        actionType: ApprovalActionType.UpdateCalculationConfig,
        targetResource: 'zakat_nisab_reference',
        proposedPayload: { goldPricePerGramIdr: 1_600_000 },
        reason: 'Penyesuaian harga emas BAZNAS triwulan II 2026',
        proposedBy: 'admin-1',
        proposedByEmail: 'admin1@siraj.id',
        status: 'pending' as 'pending' | 'approved' | 'rejected' | 'expired',
        decidedBy: null as string | null,
        decidedByEmail: null as string | null,
        decisionNote: null as string | null,
        decidedAt: null as Date | null,
        expiresAt: new Date(Date.now() + 3600_000),
        save: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      };

      const approvalModel = {
        findById: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<typeof pendingDoc>>().mockResolvedValue(pendingDoc),
        }),
      };

      const configUpdateExec = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});
      const configModel = {
        findOne: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<{ version: number }>>().mockResolvedValue({ version: 2 }),
        }),
        updateOne: jest.fn().mockReturnValue({ exec: configUpdateExec }),
      };

      const auditService = {
        record: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };
      const securityService = {
        recordEvent: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };

      const service = new AdminApprovalsService(
        approvalModel as never,
        configModel as never,
        auditService as never,
        securityService as never,
      );

      // Admin 1 tries to self-approve -> BLOCKED + High SecurityEvent
      await expect(
        service.decide(
          { userId: 'admin-1', email: 'admin1@siraj.id', role: 'admin' },
          approvalId.toString(),
          { decision: 'approved', decisionNote: 'Self approve attempt' },
          {},
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.High,
          eventType: 'ADMIN_SELF_APPROVAL_BLOCKED',
        }),
      );

      // Admin 2 approves -> SUCCEEDS + increments system_configs version to 3 + records audit
      const decided = await service.decide(
        { userId: 'admin-2', email: 'admin2@siraj.id', role: 'admin' },
        approvalId.toString(),
        { decision: 'approved', decisionNote: 'Terverifikasi sesuai SK BAZNAS terbaru.' },
        {},
      );

      expect(decided.status).toBe('approved');
      expect(decided.appliedConfigVersion).toBe(3);
      expect(configModel.updateOne).toHaveBeenCalled();
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'ADMIN_APPROVAL_EXECUTED' }),
      );
    });
  });

  describe('3. Continuous Integrity Monitoring (Ledger, Payment & Audit Chain Reconciliation — PRD §8.10)', () => {
    it('detects tampered audit chain, ledger balance mismatch, and orphan paid donations without deleting evidence', async () => {
      const uid = new Types.ObjectId();

      const auditService = {
        verifyChain: jest
          .fn<() => Promise<{ valid: boolean; checkedCount: number; brokenAtSequence: number; reason: string }>>()
          .mockResolvedValue({
            valid: false,
            checkedCount: 5,
            brokenAtSequence: 4,
            reason: 'HMAC mismatch',
          }),
      };

      const securityService = {
        recordEvent: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };

      // Posted TX says +1,000,000, but tampered Ledger only shows +500,000
      const txModel = {
        find: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn<() => Promise<Array<Record<string, unknown>>>>()
              .mockResolvedValue([{ userId: uid, type: TransactionType.Income, amount: 1_000_000 }]),
          }),
        }),
      };
      const ledgerModel = {
        find: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn<() => Promise<Array<Record<string, unknown>>>>()
              .mockResolvedValue([{ userId: uid, signedAmount: 500_000 }]),
          }),
        }),
      };

      // Paid donation exists WITHOUT matching verified payment_event!
      const donationModel = {
        find: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn<() => Promise<Array<Record<string, unknown>>>>()
              .mockResolvedValue([
                { paymentReference: 'SDK-ORPHAN-1', amountIdr: 250_000, paymentStatus: 'verified_paid' },
              ]),
          }),
        }),
      };
      const paymentEventModel = {
        find: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn<() => Promise<Array<Record<string, unknown>>>>().mockResolvedValue([]),
          }),
        }),
      };

      const integrityCheckModel = {
        create: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(async (doc) => ({
          _id: new Types.ObjectId(),
          ...(doc as Record<string, unknown>),
        })),
      };

      const configService = { get: () => 'test' } as unknown as ConfigService;

      const monitor = new IntegrityMonitorService(
        integrityCheckModel as never,
        {} as never,
        {} as never,
        {} as never,
        txModel as never,
        ledgerModel as never,
        donationModel as never,
        paymentEventModel as never,
        {} as never,
        auditService as never,
        securityService as never,
        configService,
      );

      const report = await monitor.runFullIntegrityCheck('manual', 'auditor-1', 'corr-int-1');

      expect(report.overallStatus).toBe('critical_discrepancy');
      expect(report.auditChainCheck.valid).toBe(false);
      expect(report.ledgerReconciliation.consistent).toBe(false);
      expect(report.ledgerReconciliation.discrepanciesCount).toBe(1);
      expect(report.paymentReconciliation.consistent).toBe(false);
      expect(report.paymentReconciliation.orphanPaidDonations).toBe(1);

      // Three distinct Critical SecurityEvents raised for all 3 discrepancies
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.Critical,
          eventType: 'AUDIT_CHAIN_TAMPER_DETECTED',
        }),
      );
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.Critical,
          eventType: 'LEDGER_BALANCE_DISCREPANCY',
        }),
      );
      expect(securityService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: SecuritySeverity.Critical,
          eventType: 'PAYMENT_RECONCILIATION_MISMATCH',
        }),
      );
    });
  });
});
