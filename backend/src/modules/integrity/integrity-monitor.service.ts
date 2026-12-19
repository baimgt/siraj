import * as fs from 'fs';
import * as path from 'path';
import { Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { IntegrityCheck, IntegrityCheckDocument } from './schemas/integrity-check.schema';
import { AdminApproval, AdminApprovalDocument } from './schemas/admin-approval.schema';
import { AuditService } from '../audit/audit.service';
import { AuditLog, AuditLogDocument } from '../audit/schemas/audit-log.schema';
import { SecurityService } from '../security/security.service';
import {
  SecurityEvent,
  SecurityEventDocument,
  SecuritySeverity,
} from '../security/schemas/security-event.schema';
import { Transaction, TransactionDocument } from '../accounting/schemas/transaction.schema';
import { LedgerEntry, LedgerEntryDocument } from '../accounting/schemas/ledger-entry.schema';
import { computeSignedLedgerDelta } from '../accounting/accounting.service';
import { Donation, DonationDocument } from '../sedekah/schemas/donation.schema';
import { PaymentEvent, PaymentEventDocument } from '../sedekah/schemas/payment-event.schema';
import { SystemConfig, SystemConfigDocument } from '../catalog/schemas/system-config.schema';
import { TriageSecurityEventDto } from './dto/integrity.dto';

/**
 * Continuous Integrity Monitoring & Admin Security Dashboard Service (PRD §8.10, §12.1 & §16)
 */
@Injectable()
export class IntegrityMonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntegrityMonitorService.name);
  private intervalHandle: NodeJS.Timeout | null = null;

  constructor(
    @InjectModel(IntegrityCheck.name)
    private readonly integrityCheckModel: Model<IntegrityCheckDocument>,
    @InjectModel(AdminApproval.name)
    private readonly approvalModel: Model<AdminApprovalDocument>,
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>,
    @InjectModel(SecurityEvent.name)
    private readonly securityEventModel: Model<SecurityEventDocument>,
    @InjectModel(Transaction.name)
    private readonly txModel: Model<TransactionDocument>,
    @InjectModel(LedgerEntry.name)
    private readonly ledgerModel: Model<LedgerEntryDocument>,
    @InjectModel(Donation.name)
    private readonly donationModel: Model<DonationDocument>,
    @InjectModel(PaymentEvent.name)
    private readonly paymentEventModel: Model<PaymentEventDocument>,
    @InjectModel(SystemConfig.name)
    private readonly systemConfigModel: Model<SystemConfigDocument>,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    const env = this.configService.get<string>('nodeEnv');
    if (env === 'test') return;

    // Periodic integrity check every 15 minutes (unref'd so shutdown is clean)
    this.intervalHandle = setInterval(() => {
      void this.runFullIntegrityCheck('scheduled', 'system-scheduler').catch((err) => {
        this.logger.warn(`Scheduled integrity check skipped: ${(err as Error).message}`);
      });
    }, 15 * 60 * 1000);
    this.intervalHandle.unref();
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  /**
   * Executes full cross-collection data integrity verification (PRD §8.10):
   * 1) Audit log HMAC-SHA256 hash chain verification
   * 2) Accounting ledger_entries vs posted transactions reconciliation
   * 3) Paid donations vs verified payment_events reconciliation
   */
  async runFullIntegrityCheck(
    triggerType: 'scheduled' | 'manual',
    triggeredBy: string,
    correlationId?: string,
  ) {
    // 1. Audit Log Hash Chain Verification
    const auditChain = await this.auditService.verifyChain();
    if (!auditChain.valid) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'AUDIT_CHAIN_TAMPER_DETECTED',
        summary: `Integritas audit log terganggu pada sequence #${auditChain.brokenAtSequence}: ${auditChain.reason}`,
        details: { ...auditChain },
        correlationId,
      });
    }

    // 2. Accounting Ledger vs Posted Transactions Reconciliation
    const [activeTxs, ledgerEntries] = await Promise.all([
      this.txModel.find({ status: 'posted' }).lean().exec(),
      this.ledgerModel.find().lean().exec(),
    ]);

    const expectedByUser = new Map<string, number>();
    for (const tx of activeTxs) {
      const uid = tx.userId.toString();
      const delta = computeSignedLedgerDelta(tx.type, tx.amount).signedAmount;
      expectedByUser.set(uid, (expectedByUser.get(uid) || 0) + delta);
    }

    const ledgerByUser = new Map<string, number>();
    for (const entry of ledgerEntries) {
      const uid = entry.userId.toString();
      ledgerByUser.set(uid, (ledgerByUser.get(uid) || 0) + entry.signedAmount);
    }

    const allUserIds = new Set([...expectedByUser.keys(), ...ledgerByUser.keys()]);
    const ledgerDiscrepancies: Array<{
      userId: string;
      expectedBalance: number;
      ledgerBalance: number;
    }> = [];

    for (const uid of allUserIds) {
      const expectedBalance = expectedByUser.get(uid) || 0;
      const ledgerBalance = ledgerByUser.get(uid) || 0;
      if (expectedBalance !== ledgerBalance) {
        ledgerDiscrepancies.push({ userId: uid, expectedBalance, ledgerBalance });
      }
    }

    if (ledgerDiscrepancies.length > 0) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'LEDGER_BALANCE_DISCREPANCY',
        summary: `Terdeteksi ${ledgerDiscrepancies.length} ketidaksesuaian saldo antara ledger_entries dan transactions.`,
        details: { discrepancies: ledgerDiscrepancies.slice(0, 10) },
        correlationId,
      });
    }

    // 3. Payment & Donation Reconciliation
    const [paidDonations, paidEvents] = await Promise.all([
      this.donationModel.find({ paymentStatus: 'verified_paid' }).lean().exec(),
      this.paymentEventModel.find({ eventStatus: 'paid' }).lean().exec(),
    ]);

    const verifiedRefSet = new Set(paidEvents.map((e) => `${e.paymentReference}:${e.verifiedAmountIdr}`));
    let orphanPaidDonations = 0;
    for (const d of paidDonations) {
      if (!verifiedRefSet.has(`${d.paymentReference}:${d.amountIdr}`)) {
        orphanPaidDonations += 1;
      }
    }

    if (orphanPaidDonations > 0) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'PAYMENT_RECONCILIATION_MISMATCH',
        summary: `Ditemukan ${orphanPaidDonations} donasi berstatus paid tanpa catatan payment_events terverifikasi.`,
        details: { orphanPaidDonations, checkedPaidDonations: paidDonations.length },
        correlationId,
      });
    }

    const ledgerConsistent = ledgerDiscrepancies.length === 0;
    const paymentConsistent = orphanPaidDonations === 0;
    const overallStatus: 'healthy' | 'warnings' | 'critical_discrepancy' =
      !auditChain.valid || !ledgerConsistent || !paymentConsistent
        ? 'critical_discrepancy'
        : 'healthy';

    const record = await this.integrityCheckModel.create({
      triggerType,
      triggeredBy,
      overallStatus,
      auditChainCheck: {
        valid: auditChain.valid,
        checkedCount: auditChain.checkedCount,
        brokenAtSequence: auditChain.brokenAtSequence,
        reason: auditChain.reason,
      },
      ledgerReconciliation: {
        consistent: ledgerConsistent,
        checkedUsers: allUserIds.size,
        discrepanciesCount: ledgerDiscrepancies.length,
        details: ledgerDiscrepancies.slice(0, 20),
      },
      paymentReconciliation: {
        consistent: paymentConsistent,
        checkedPaidDonations: paidDonations.length,
        orphanPaidDonations,
        campaignMismatchCount: 0,
      },
      checkedAt: new Date(),
    });

    return {
      id: record._id.toString(),
      triggerType: record.triggerType,
      triggeredBy: record.triggeredBy,
      overallStatus: record.overallStatus,
      auditChainCheck: record.auditChainCheck,
      ledgerReconciliation: record.ledgerReconciliation,
      paymentReconciliation: record.paymentReconciliation,
      checkedAt: record.checkedAt,
    };
  }

  /**
   * Returns all 10 PRD §12.1 Security Dashboard indicators
   */
  async getSecurityDashboard() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      failedLogins24h,
      unusualLogins24h,
      unauthorizedAttempts24h,
      sensitiveChanges24h,
      discrepancyAlerts,
      botAnomalies24h,
      manipulationAttempts24h,
      latestCheck,
      pendingApprovalsCount,
      recentAdminActivities,
      openEvents,
      restrictionCfg,
    ] = await Promise.all([
      this.securityEventModel
        .countDocuments({
          eventType: { $in: ['LOGIN_FAILED', 'LOGIN_FAILED_UNKNOWN_OR_INACTIVE'] },
          serverTimestamp: { $gte: since24h },
        })
        .exec(),
      this.securityEventModel
        .countDocuments({
          eventType: { $in: ['ACCOUNT_LOCKED_BRUTE_FORCE', 'REFRESH_TOKEN_REUSE_DETECTED'] },
          serverTimestamp: { $gte: since24h },
        })
        .exec(),
      this.securityEventModel
        .countDocuments({
          eventType: { $in: ['ADMIN_SELF_APPROVAL_BLOCKED', 'UNAUTHORIZED_ACCESS'] },
          serverTimestamp: { $gte: since24h },
        })
        .exec(),
      this.auditLogModel.countDocuments({ serverTimestamp: { $gte: since24h } }).exec(),
      this.securityEventModel
        .countDocuments({
          eventType: {
            $in: ['LEDGER_BALANCE_DISCREPANCY', 'PAYMENT_RECONCILIATION_MISMATCH', 'PAYMENT_AMOUNT_MISMATCH'],
          },
          status: { $ne: 'resolved' },
        })
        .exec(),
      this.securityEventModel
        .countDocuments({
          eventType: { $in: ['GAMIFICATION_BOT_VELOCITY_ANOMALY', 'GREEN_ISLAM_DUPLICATE_EVIDENCE'] },
          serverTimestamp: { $gte: since24h },
        })
        .exec(),
      this.securityEventModel
        .countDocuments({
          eventType: {
            $in: [
              'AI_PROMPT_INJECTION_ATTEMPT',
              'FORGED_PAYMENT_WEBHOOK',
              'AUDIT_CHAIN_TAMPER_DETECTED',
            ],
          },
          serverTimestamp: { $gte: since24h },
        })
        .exec(),
      this.integrityCheckModel.findOne().sort({ checkedAt: -1 }).lean().exec(),
      this.approvalModel.countDocuments({ status: 'pending' }).exec(),
      this.auditLogModel
        .find({ actorRole: { $in: ['admin', 'security_auditor'] } })
        .sort({ serverTimestamp: -1 })
        .limit(10)
        .lean()
        .exec(),
      this.securityEventModel
        .find({ status: { $ne: 'resolved' } })
        .sort({ serverTimestamp: -1 })
        .limit(20)
        .lean()
        .exec(),
      this.systemConfigModel.findOne({ key: 'incident_containment_mode' }).lean().exec(),
    ]);

    const openBySeverity = {
      informational: 0,
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };
    for (const ev of openEvents) {
      if (ev.severity in openBySeverity) {
        openBySeverity[ev.severity as keyof typeof openBySeverity] += 1;
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      indicators: {
        failedLogins24h,
        unusualLogins24h,
        unauthorizedAttempts24h,
        sensitiveChanges24h,
        discrepancyAlerts,
        botAnomalies24h,
        manipulationAttempts24h,
        pendingApprovalsCount,
      },
      openAlertsBySeverity: openBySeverity,
      latestIntegrityCheck: latestCheck
        ? {
            id: latestCheck._id.toString(),
            overallStatus: latestCheck.overallStatus,
            auditChainValid: latestCheck.auditChainCheck.valid,
            ledgerConsistent: latestCheck.ledgerReconciliation.consistent,
            paymentConsistent: latestCheck.paymentReconciliation.consistent,
            checkedAt: latestCheck.checkedAt,
          }
        : null,
      backupPosture: this.inspectBackupPosture(),
      containmentMode: {
        riskyOperationsRestricted: Boolean(
          (restrictionCfg?.value as { restricted?: boolean } | undefined)?.restricted,
        ),
      },
      openSecurityEvents: openEvents.map((e) => ({
        id: e._id.toString(),
        severity: e.severity,
        eventType: e.eventType,
        summary: e.summary,
        status: e.status,
        serverTimestamp: e.serverTimestamp,
      })),
      recentAdminActivities: recentAdminActivities.map((a) => ({
        activityId: a.activityId,
        actorId: a.actorId,
        actorRole: a.actorRole,
        action: a.action,
        module: a.module,
        status: a.status,
        serverTimestamp: a.serverTimestamp,
      })),
    };
  }

  async triageEvent(
    actor: { userId: string; role: string },
    eventId: string,
    dto: TriageSecurityEventDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(eventId)) {
      throw new NotFoundException('Security event tidak ditemukan.');
    }
    const event = await this.securityEventModel.findById(eventId).exec();
    if (!event) throw new NotFoundException('Security event tidak ditemukan.');

    const beforeStatus = event.status;
    event.status = dto.status;
    event.details = {
      ...(event.details || {}),
      triageNote: dto.resolutionNote || null,
      triagedBy: actor.userId,
      triagedAt: new Date().toISOString(),
    };
    await event.save();

    await this.auditService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'SECURITY_EVENT_TRIAGED',
      module: 'admin-security',
      resourceType: 'SecurityEvent',
      resourceId: event._id.toString(),
      before: { status: beforeStatus },
      after: { status: dto.status },
      reason: dto.resolutionNote || 'Security triage update',
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return { id: event._id.toString(), status: event.status };
  }

  getIncidentResponsePlaybook() {
    return {
      rpoTargetMinutes: 15,
      rtoTargetHours: 4,
      evidencePreservationRule:
        'Bukti kejadian (audit_logs, security_events, payment_events, ledger_entries) DILARANG dihapus atau diubah selama maupun setelah pemeriksaan insiden (PRD §16).',
      steps: [
        '1. Verifikasi security alert (High/Critical) & Correlation ID pada Security Dashboard.',
        '2. Pastikan catatan aktivitas terkait utuh dengan menjalankan GET /api/audit/verify.',
        '3. Kirim notifikasi ke petugas keamanan & pemangku kepentingan terkait.',
        '4. Aktifkan pembatasan operasi berisiko via Dual Approval (RESTRICT_RISKY_OPERATIONS) bila diperlukan.',
        '5. Amankan bukti digital (snapshot audit, sesi, dan log terkait) tanpa modifikasi.',
        '6. Lakukan investigasi akar penyebab (root cause analysis) & cabut sesi/kredensial terdampak.',
        '7. Jalankan pemulihan data dari backup terenkripsi / PITR apabila terjadi kerusakan data.',
        '8. Terapkan perbaikan keamanan & uji regresi otomatis.',
        '9. Verifikasi ulang seluruh integritas saldo ledger, donasi, dan rantai hash audit.',
        '10. Dokumentasikan laporan insiden pasca-kejadian.',
      ],
    };
  }

  private inspectBackupPosture() {
    const backupDir = path.resolve(process.cwd(), '..', 'backups');
    let latestBackupFile: string | null = null;
    let latestBackupTime: string | null = null;

    try {
      if (fs.existsSync(backupDir)) {
        const files = fs
          .readdirSync(backupDir)
          .filter((f) => f.endsWith('.sha256'))
          .sort()
          .reverse();
        if (files.length > 0) {
          latestBackupFile = files[0];
          latestBackupTime = fs.statSync(path.join(backupDir, files[0])).mtime.toISOString();
        }
      }
    } catch {
      // Non-fatal in containerized environments using Atlas PITR
    }

    return {
      rpoTarget: 'Maksimal 15 menit (MongoDB Atlas Continuous PITR)',
      rtoTarget: 'Maksimal 4 jam untuk layanan inti',
      latestLocalManifest: latestBackupFile,
      latestLocalBackupAt: latestBackupTime,
      recommendedMode: 'MongoDB Atlas Encrypted Continuous Backup + Off-Cluster Archive',
    };
  }
}
