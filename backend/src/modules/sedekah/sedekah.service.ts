import * as crypto from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Campaign, CampaignDocument } from './schemas/campaign.schema';
import { Donation, DonationDocument } from './schemas/donation.schema';
import { PaymentEvent, PaymentEventDocument } from './schemas/payment-event.schema';
import { CreateDonationDto, PaymentWebhookDto } from './dto/sedekah.dto';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { SecuritySeverity } from '../security/schemas/security-event.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationCategory } from '../notifications/schemas/notification.schema';
import {
  canonicalStringify,
  computeHmacSha256,
  sha256Hex,
  timingSafeEqualHex,
} from '../../common/utils/crypto.util';

const SEED_CAMPAIGNS = [
  {
    slug: 'air-bersih-masjid-nusantara',
    title: 'Air Bersih & Penghijauan Masjid Nusantara',
    category: 'air_bersih' as const,
    summary: 'Pembangunan sumur bor, filtrasi air wudu, dan penanaman pohon di masjid daerah kekeringan.',
    beneficiaryInfo: '25 Masjid & 4.200 jamaah di wilayah NTT, NTB, dan Gunungkidul.',
    partnerOrganization: 'LAZ Mitra Terverifikasi SIRAJ',
    targetAmountIdr: 100_000_000,
    collectedAmountIdr: 42_500_000,
    disbursedAmountIdr: 25_000_000,
    donorsCount: 184,
    status: 'active' as const,
    disbursementReports: [
      'Tahap 1: Instalasi 6 unit filtrasi air wudu di Gunungkidul selesai (Rp 25.000.000).',
    ],
  },
  {
    slug: 'beasiswa-santri-tahfidz',
    title: 'Beasiswa Pendidikan Santri & Mahasiswa Dhuafa',
    category: 'pendidikan' as const,
    summary: 'Dukungan biaya pendidikan, buku, dan perangkat belajar bagi santri berprestasi dari keluarga prasejahtera.',
    beneficiaryInfo: '120 Santri & Mahasiswa di 14 pesantren mitra resmi.',
    partnerOrganization: 'Yayasan Pendidikan Amanah Nusantara',
    targetAmountIdr: 150_000_000,
    collectedAmountIdr: 68_200_000,
    disbursedAmountIdr: 40_000_000,
    donorsCount: 312,
    status: 'active' as const,
    disbursementReports: [
      'Tahap 1: Penyaluran beasiswa semester ganjil untuk 50 santri (Rp 40.000.000).',
    ],
  },
  {
    slug: 'pangan-tanggap-bencana',
    title: 'Dapur Umum & Paket Pangan Tanggap Bencana',
    category: 'kemanusiaan' as const,
    summary: 'Penyediaan makanan siap saji, air minum, dan kebutuhan pokok bagi keluarga terdampak bencana alam.',
    beneficiaryInfo: 'Keluarga penyintas banjir & longsor di posko darurat terverifikasi.',
    partnerOrganization: 'Tim Relawan Kemanusiaan SIRAJ',
    targetAmountIdr: 80_000_000,
    collectedAmountIdr: 31_750_000,
    disbursedAmountIdr: 15_000_000,
    donorsCount: 149,
    status: 'active' as const,
    disbursementReports: [
      'Tahap 1: 750 paket sembako dan dapur umum 3 hari tersalurkan (Rp 15.000.000).',
    ],
  },
];

@Injectable()
export class SedekahService implements OnModuleInit {
  private readonly logger = new Logger(SedekahService.name);

  constructor(
    @InjectModel(Campaign.name) private readonly campaignModel: Model<CampaignDocument>,
    @InjectModel(Donation.name) private readonly donationModel: Model<DonationDocument>,
    @InjectModel(PaymentEvent.name) private readonly paymentEventModel: Model<PaymentEventDocument>,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const camp of SEED_CAMPAIGNS) {
        await this.campaignModel
          .updateOne({ slug: camp.slug }, { $setOnInsert: camp }, { upsert: true })
          .exec();
      }
    } catch (err) {
      this.logger.warn(`Skipping campaigns seed: ${(err as Error).message}`);
    }
  }

  async listCampaigns(category?: string) {
    const filter: Record<string, unknown> = { status: 'active' };
    if (category && category !== 'all') filter.category = category;

    const docs = await this.campaignModel.find(filter).sort({ createdAt: -1 }).lean().exec();
    const list = docs.length > 0 ? docs : SEED_CAMPAIGNS;

    return list.map((c) => ({
      slug: c.slug,
      title: c.title,
      category: c.category,
      summary: c.summary,
      beneficiaryInfo: c.beneficiaryInfo,
      partnerOrganization: c.partnerOrganization,
      targetAmountIdr: c.targetAmountIdr,
      collectedAmountIdr: c.collectedAmountIdr,
      disbursedAmountIdr: c.disbursedAmountIdr,
      donorsCount: c.donorsCount,
      progressPercent: Math.min(100, Math.round((c.collectedAmountIdr / c.targetAmountIdr) * 100)),
      disbursementReports: c.disbursementReports,
    }));
  }

  /**
   * Step 1-4 of Donation Flow (PRD §8.7):
   * Always creates a PENDING donation; client NEVER marks a donation as paid directly.
   */
  async createDonationIntent(
    userId: string,
    userRole: string,
    dto: CreateDonationDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const campaign = await this.campaignModel
      .findOne({ slug: dto.campaignSlug, status: 'active' })
      .exec();
    if (!campaign) {
      throw new NotFoundException('Kampanye sedekah tidak ditemukan atau sudah berakhir.');
    }

    const paymentReference = `SDK-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(4)
      .toString('hex')
      .toUpperCase()}`;

    const donation = await this.donationModel.create({
      paymentReference,
      userId: new Types.ObjectId(userId),
      campaignId: campaign._id,
      campaignTitle: campaign.title,
      amountIdr: dto.amountIdr,
      currency: 'IDR',
      isRecurring: Boolean(dto.isRecurring),
      isAnonymous: Boolean(dto.isAnonymous),
      doaMessage: dto.doaMessage?.trim() || null,
      paymentStatus: 'pending',
      disbursementStatus: 'awaiting_payment',
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'DONATION_INTENT_CREATED',
      module: 'smart-sedekah',
      resourceType: 'Donation',
      resourceId: donation._id.toString(),
      after: {
        paymentReference,
        campaignSlug: campaign.slug,
        amountIdr: dto.amountIdr,
        paymentStatus: 'pending',
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      id: donation._id.toString(),
      paymentReference,
      campaignTitle: campaign.title,
      amountIdr: donation.amountIdr,
      paymentStatus: donation.paymentStatus,
      disbursementStatus: donation.disbursementStatus,
      paymentInstruction:
        'Selesaikan pembayaran melalui payment gateway resmi. Status akan berubah menjadi TERVERIFIKASI otomatis setelah callback bertanda tangan digital dikonfirmasi backend.',
    };
  }

  /**
   * Payment Gateway Signed Webhook Verification (PRD §3.8, §8.7 & §8.15)
   * - Verifies HMAC-SHA256 signature (rejects forged callbacks)
   * - Enforces replay window (<= 5 min timestamp skew) + unique providerEventId (rejects replays)
   * - Verifies amount matches server-recorded donation (prevents amount tampering)
   * - Atomically marks donation paid & updates campaign totals
   */
  verifyWebhookSignature(payload: PaymentWebhookDto, signatureHeader: string | undefined): boolean {
    if (!signatureHeader || !/^[0-9a-fA-F]{64}$/.test(signatureHeader)) {
      return false;
    }
    const secret = this.configService.get<string>('security.paymentWebhookSecret')!;
    const expected = computeHmacSha256(secret, canonicalStringify(payload));
    return timingSafeEqualHex(expected, signatureHeader.toLowerCase());
  }

  async processPaymentWebhook(
    dto: PaymentWebhookDto,
    signatureHeader: string | undefined,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    // 1. Verify HMAC digital signature
    if (!this.verifyWebhookSignature(dto, signatureHeader)) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'FORGED_PAYMENT_WEBHOOK',
        summary: `Callback pembayaran ditolak: tanda tangan digital tidak valid untuk ${dto.paymentReference}.`,
        details: { paymentReference: dto.paymentReference, providerEventId: dto.providerEventId },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Tanda tangan digital callback pembayaran tidak valid.');
    }

    // 2. Timestamp replay window check (max 5 minutes skew)
    const nowUnix = Math.floor(Date.now() / 1000);
    if (Math.abs(nowUnix - dto.timestampUnix) > 300) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.High,
        eventType: 'STALE_PAYMENT_WEBHOOK_REPLAY',
        summary: `Callback pembayaran kadaluarsa/replay ditolak (${dto.providerEventId}).`,
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new BadRequestException('Timestamp callback pembayaran kedaluwarsa (anti-replay).');
    }

    // 3. Anti-replay unique event persistence
    try {
      await this.paymentEventModel.create({
        providerEventId: dto.providerEventId,
        paymentReference: dto.paymentReference,
        eventStatus: dto.status,
        verifiedAmountIdr: dto.amountIdr,
        signatureHash: sha256Hex(signatureHeader!),
        processedAt: new Date(),
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        await this.securityService.recordEvent({
          severity: SecuritySeverity.Medium,
          eventType: 'DUPLICATE_PAYMENT_WEBHOOK_REJECTED',
          summary: `Callback pembayaran duplikat (${dto.providerEventId}) ditolak.`,
          ipAddress: meta.ip,
          userAgent: meta.ua,
          correlationId: meta.correlationId,
        });
        throw new ConflictException('Event callback pembayaran sudah pernah diproses (duplikat).');
      }
      throw err;
    }

    const donation = await this.donationModel
      .findOne({ paymentReference: dto.paymentReference })
      .exec();
    if (!donation) {
      throw new NotFoundException('Referensi donasi tidak ditemukan.');
    }

    // 4. Amount integrity verification
    if (donation.amountIdr !== dto.amountIdr) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'PAYMENT_AMOUNT_MISMATCH',
        userId: donation.userId.toString(),
        summary: `Nominal callback (${dto.amountIdr}) tidak cocok dengan donasi server (${donation.amountIdr}).`,
        details: { paymentReference: dto.paymentReference },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new BadRequestException('Nominal pembayaran tidak sesuai dengan catatan transaksi.');
    }

    if (donation.paymentStatus === 'verified_paid') {
      throw new ConflictException('Donasi ini sudah berstatus lunas terverifikasi.');
    }

    const beforeStatus = donation.paymentStatus;
    if (dto.status === 'paid') {
      donation.paymentStatus = 'verified_paid';
      donation.disbursementStatus = 'awaiting_disbursement';
      donation.providerTransactionId = dto.providerTransactionId;
      donation.paidAt = new Date();
      await donation.save();

      // Atomic increment on campaign total
      await this.campaignModel
        .updateOne(
          { _id: donation.campaignId },
          { $inc: { collectedAmountIdr: donation.amountIdr, donorsCount: 1 } },
        )
        .exec();

      await this.notificationsService.notifyUser({
        userId: donation.userId.toString(),
        category: NotificationCategory.Transaction,
        title: 'Sedekah Terverifikasi',
        body: `Alhamdulillah, donasi Rp ${donation.amountIdr.toLocaleString('id-ID')} untuk "${donation.campaignTitle}" telah terverifikasi (Ref: ${donation.paymentReference}).`,
        isSensitive: true,
        lockScreenPreview: 'Status sedekah Anda telah terverifikasi di SIRAJ.',
      });
    } else {
      donation.paymentStatus = dto.status;
      donation.providerTransactionId = dto.providerTransactionId;
      await donation.save();
    }

    await this.auditService.record({
      actorId: 'payment-gateway-webhook',
      actorRole: 'system',
      action: 'DONATION_PAYMENT_STATUS_VERIFIED',
      module: 'smart-sedekah',
      resourceType: 'Donation',
      resourceId: donation._id.toString(),
      before: { paymentStatus: beforeStatus },
      after: {
        paymentStatus: donation.paymentStatus,
        disbursementStatus: donation.disbursementStatus,
        providerEventId: dto.providerEventId,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      paymentReference: donation.paymentReference,
      paymentStatus: donation.paymentStatus,
      disbursementStatus: donation.disbursementStatus,
    };
  }

  async getUserDonations(userId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const filter = { userId: new Types.ObjectId(userId) };

    const [items, total] = await Promise.all([
      this.donationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec(),
      this.donationModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map((d) => ({
        id: d._id.toString(),
        paymentReference: d.paymentReference,
        campaignTitle: d.campaignTitle,
        amountIdr: d.amountIdr,
        paymentStatus: d.paymentStatus,
        disbursementStatus: d.disbursementStatus,
        isRecurring: d.isRecurring,
        paidAt: d.paidAt,
        createdAt: (d as unknown as { createdAt?: Date }).createdAt,
      })),
      pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
    };
  }
}
