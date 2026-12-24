import * as crypto from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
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
import { ShopeePayGatewayService } from './shopeepay-gateway.service';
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
    story:
      'Di sejumlah wilayah NTT, NTB, dan Gunungkidul, jamaah masih harus menempuh perjalanan jauh atau membeli air tangki demi berwudu dan memenuhi kebutuhan dasar masjid setiap hari.\n\nMelalui program Air Bersih & Penghijauan Masjid Nusantara, setiap sedekah yang terverifikasi dihimpun untuk pengeboran sumur air bersih, pemasangan tandon dan unit filtrasi air wudu higienis, sekaligus penanaman pohon peneduh di area halaman masjid agar sumber air tetap terjaga.\n\nSeluruh penerimaan dana dihitung otomatis dari transaksi terverifikasi dan setiap tahap penyaluran diumumkan langsung pada tab Kabar Terbaru kampanye ini.',
    location: 'NTT, NTB & Gunungkidul',
    partnerVerified: true,
    deadlineLabel: 'Program Berkelanjutan',
    impactExamples: [
      { amountIdr: 25_000, label: 'Membantu kebutuhan pipa & sambungan air wudu jamaah.' },
      { amountIdr: 50_000, label: 'Mendukung 1 bibit pohon peneduh beserta perawatan awal.' },
      { amountIdr: 100_000, label: 'Berkontribusi pada media filtrasi air bersih masjid.' },
      { amountIdr: 250_000, label: 'Ikut mendanai komponen pengeboran & tandon komunal.' },
    ],
    fundAllocation: [
      { label: 'Konstruksi Sumur & Filtrasi', percentage: 65, description: 'Pengeboran, pompa, tandon, dan filter air wudu siap pakai.' },
      { label: 'Penghijauan Area Masjid', percentage: 15, description: 'Bibit pohon pelindung dan sistem resapan air sekitar masjid.' },
      { label: 'Perawatan & Pelatihan Takmir', percentage: 10, description: 'Pendampingan perawatan filter dan alat uji kualitas air.' },
      { label: 'Pelaporan & Operasional Amanah', percentage: 10, description: 'Dokumentasi lapangan, verifikasi, dan administrasi penyaluran.' },
    ],
    highlights: [
      'Total terkumpul dihitung langsung dari transaksi terverifikasi (tanpa angka simulasi).',
      'Status pembayaran dan status penyaluran dipisahkan secara transparan.',
      'Setiap donatur menerima nomor referensi unik untuk melacak riwayat di halaman Profil.',
    ],
    beneficiaryInfo: '25 Masjid & jamaah di wilayah NTT, NTB, dan Gunungkidul.',
    partnerOrganization: 'LAZ Mitra Terverifikasi SIRAJ',
    targetAmountIdr: 100_000_000,
    collectedAmountIdr: 0,
    disbursedAmountIdr: 0,
    donorsCount: 0,
    status: 'active' as const,
    disbursementReports: [],
  },
  {
    slug: 'beasiswa-santri-tahfidz',
    title: 'Beasiswa Pendidikan Santri & Mahasiswa Dhuafa',
    category: 'pendidikan' as const,
    summary: 'Dukungan biaya pendidikan, buku, dan perangkat belajar bagi santri berprestasi dari keluarga prasejahtera.',
    story:
      'Banyak santri dan mahasiswa penghafal Al-Qur’an memiliki semangat belajar tinggi namun terhambat biaya pendidikan, kitab, dan kebutuhan belajar harian.\n\nProgram ini menyalurkan bantuan pendidikan terarah agar penerima manfaat bisa fokus menyelesaikan studi dan hafalan tanpa harus putus sekolah di tengah jalan.\n\nSetiap dana yang masuk terverifikasi otomatis di sistem SIRAJ dan dapat Anda pantau langsung melalui riwayat donasi pada akun Profil Anda.',
    location: 'Pesantren Mitra Se-Indonesia',
    partnerVerified: true,
    deadlineLabel: 'Program Berkelanjutan',
    impactExamples: [
      { amountIdr: 25_000, label: 'Paket alat tulis & kebutuhan belajar santri.' },
      { amountIdr: 50_000, label: 'Dukungan 1 mushaf Al-Qur’an / buku ajar.' },
      { amountIdr: 100_000, label: 'Subsidi biaya pendidikan bulanan penerima beasiswa.' },
      { amountIdr: 250_000, label: 'Bantuan perlengkapan belajar & kitab semesteran.' },
    ],
    fundAllocation: [
      { label: 'Bantuan Biaya Pendidikan (SPP)', percentage: 60, description: 'Pembayaran langsung ke lembaga pendidikan mitra.' },
      { label: 'Buku, Kitab & Perangkat Belajar', percentage: 25, description: 'Pengadaan buku ajar, mushaf, dan perlengkapan sekolah.' },
      { label: 'Pembinaan & Mentoring', percentage: 5, description: 'Evaluasi akademik dan pendampingan karakter santri.' },
      { label: 'Administrasi & Pelaporan', percentage: 10, description: 'Seleksi penerima, audit distribusi, dan laporan berkala.' },
    ],
    highlights: [
      'Penyaluran langsung ke lembaga pendidikan mitra yang telah diverifikasi.',
      'Anda dapat berdonasi sebagai Hamba Allah (anonim) maupun menampilkan nama.',
      'Buka detail transaksi kapan saja melalui tab Riwayat Transaksi di Profil.',
    ],
    beneficiaryInfo: 'Santri & mahasiswa di pesantren mitra resmi.',
    partnerOrganization: 'Yayasan Pendidikan Amanah Nusantara',
    targetAmountIdr: 150_000_000,
    collectedAmountIdr: 0,
    disbursedAmountIdr: 0,
    donorsCount: 0,
    status: 'active' as const,
    disbursementReports: [],
  },
  {
    slug: 'pangan-tanggap-bencana',
    title: 'Dapur Umum & Paket Pangan Tanggap Bencana',
    category: 'kemanusiaan' as const,
    summary: 'Penyediaan makanan siap saji, air minum, dan kebutuhan pokok bagi keluarga terdampak bencana alam.',
    story:
      'Ketika banjir, longsor, atau keadaan darurat melanda, kebutuhan paling mendesak warga adalah makanan siap saji yang layak, air minum bersih, serta paket sembako untuk bertahan selama masa pemulihan.\n\nProgram Dapur Umum & Paket Pangan Tanggap Bencana menyiapkan logistik pangan cepat saji dan paket keluarga yang dikoordinasikan bersama relawan lapangan di posko terverifikasi.\n\nSeluruh kontribusi hanya dihitung setelah pembayaran terverifikasi resmi dan setiap pencairan diinformasikan secara terbuka.',
    location: 'Posko Darurat Nasional',
    partnerVerified: true,
    deadlineLabel: 'Program Berkelanjutan',
    impactExamples: [
      { amountIdr: 25_000, label: 'Menyediakan 1 porsi makanan siap saji & air minum.' },
      { amountIdr: 50_000, label: 'Paket makan hangat untuk 2 penyintas di posko.' },
      { amountIdr: 100_000, label: 'Mendukung kebutuhan beras & lauk dapur umum.' },
      { amountIdr: 250_000, label: '1 paket pangan dasar untuk 1 keluarga terdampak.' },
    ],
    fundAllocation: [
      { label: 'Bahan Pangan & Dapur Umum', percentage: 70, description: 'Beras, lauk bergizi, air minum, dan perlengkapan masak darurat.' },
      { label: 'Distribusi & Logistik Posko', percentage: 15, description: 'Transportasi bantuan ke lokasi terdampak bencana.' },
      { label: 'Perlengkapan Kebersihan Dasar', percentage: 5, description: 'Kebutuhan sanitasi & kebersihan keluarga penyintas.' },
      { label: 'Pelaporan & Koordinasi Relawan', percentage: 10, description: 'Asesmen lokasi, pencatatan penerima, dan laporan lapangan.' },
    ],
    highlights: [
      'Koordinasi langsung dengan tim relawan kemanusiaan di posko lapangan.',
      'Dana darurat diprioritaskan untuk makanan siap saji dan air bersih.',
      'Bukti transaksi tersimpan rapi di akun SIRAJ untuk pengecekan ulang.',
    ],
    beneficiaryInfo: 'Keluarga penyintas banjir & longsor di posko darurat terverifikasi.',
    partnerOrganization: 'Tim Relawan Kemanusiaan SIRAJ',
    targetAmountIdr: 80_000_000,
    collectedAmountIdr: 0,
    disbursedAmountIdr: 0,
    donorsCount: 0,
    status: 'active' as const,
    disbursementReports: [],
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
    @Optional() private readonly shopeePayGateway?: ShopeePayGatewayService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const camp of SEED_CAMPAIGNS) {
        await this.campaignModel
          .updateOne({ slug: camp.slug }, { $setOnInsert: camp }, { upsert: true })
          .exec();
        // Backfill rich Kitabisa-style editorial metadata on existing seed campaigns without touching real counters
        await this.campaignModel
          .updateOne(
            { slug: camp.slug, $or: [{ story: { $exists: false } }, { story: '' }] },
            {
              $set: {
                story: camp.story,
                location: camp.location,
                partnerVerified: camp.partnerVerified,
                deadlineLabel: camp.deadlineLabel,
                impactExamples: camp.impactExamples,
                fundAllocation: camp.fundAllocation,
                highlights: camp.highlights,
              },
            },
          )
          .exec();
      }
      // Clean up legacy demo disbursement strings/numbers on default seed campaigns only
      await this.campaignModel
        .updateMany(
          {
            slug: { $in: SEED_CAMPAIGNS.map((c) => c.slug) },
            disbursementReports: {
              $in: [
                'Tahap 1: Instalasi 6 unit filtrasi air wudu di Gunungkidul selesai (Rp 25.000.000).',
                'Tahap 1: Penyaluran beasiswa semester ganjil untuk 50 santri (Rp 40.000.000).',
                'Tahap 1: 750 paket sembako dan dapur umum 3 hari tersalurkan (Rp 15.000.000).',
              ],
            },
          },
          { $set: { disbursedAmountIdr: 0, disbursementReports: [] } },
        )
        .exec();
    } catch (err) {
      this.logger.warn(`Skipping campaigns seed: ${(err as Error).message}`);
    }
  }

  async listCampaigns(category?: string) {
    const filter: Record<string, unknown> = { status: 'active' };
    if (category && category !== 'all') filter.category = category;

    const docs = await this.campaignModel.find(filter).sort({ createdAt: -1 }).lean().exec();
    const list = docs.length > 0 ? docs : SEED_CAMPAIGNS;

    // Aggregate REAL donation totals directly from `donations` (zero fake/stale numbers!)
    const verifiedMap = new Map<string, { total: number; count: number }>();
    const pendingMap = new Map<string, { total: number; count: number }>();
    if (docs.length > 0 && typeof this.donationModel.aggregate === 'function') {
      const stats = await this.donationModel
        .aggregate<{
          _id: { campaignId: Types.ObjectId; paymentStatus: string };
          total: number;
          count: number;
        }>([
          { $match: { paymentStatus: { $in: ['verified_paid', 'pending'] } } },
          {
            $group: {
              _id: { campaignId: '$campaignId', paymentStatus: '$paymentStatus' },
              total: { $sum: '$amountIdr' },
              count: { $sum: 1 },
            },
          },
        ])
        .exec();
      for (const row of stats) {
        const key = row._id.campaignId.toString();
        if (row._id.paymentStatus === 'verified_paid') {
          verifiedMap.set(key, { total: row.total, count: row.count });
        } else if (row._id.paymentStatus === 'pending') {
          pendingMap.set(key, { total: row.total, count: row.count });
        }
      }
    }

    const qrisActive = Boolean(this.shopeePayGateway?.isConfigured());
    const qrisStaticReady = Boolean(this.shopeePayGateway?.hasStaticQris?.());
    return list.map((c) => {
      const idStr = '_id' in c && c._id ? String(c._id) : '';
      const realVerified = verifiedMap.get(idStr);
      const realPending = pendingMap.get(idStr);
      const collectedAmountIdr = docs.length > 0 ? (realVerified?.total ?? 0) : 0;
      const donorsCount = docs.length > 0 ? (realVerified?.count ?? 0) : 0;
      const pendingAmountIdr = docs.length > 0 ? (realPending?.total ?? 0) : 0;
      const pendingCount = docs.length > 0 ? (realPending?.count ?? 0) : 0;
      const seedMeta = SEED_CAMPAIGNS.find((s) => s.slug === c.slug);

      return {
        slug: c.slug,
        title: c.title,
        category: c.category,
        summary: c.summary,
        story: (c as { story?: string }).story || seedMeta?.story || c.summary,
        location: (c as { location?: string }).location || seedMeta?.location || 'Indonesia',
        partnerVerified: (c as { partnerVerified?: boolean }).partnerVerified ?? true,
        deadlineLabel: (c as { deadlineLabel?: string }).deadlineLabel || seedMeta?.deadlineLabel || 'Program Berkelanjutan',
        impactExamples:
          ((c as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples?.length
            ? (c as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples
            : seedMeta?.impactExamples) ?? [],
        fundAllocation:
          ((c as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation?.length
            ? (c as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation
            : seedMeta?.fundAllocation) ?? [],
        highlights:
          ((c as { highlights?: string[] }).highlights?.length
            ? (c as { highlights?: string[] }).highlights
            : seedMeta?.highlights) ?? [],
        beneficiaryInfo: c.beneficiaryInfo,
        partnerOrganization: c.partnerOrganization,
        targetAmountIdr: c.targetAmountIdr,
        collectedAmountIdr,
        pendingAmountIdr,
        pendingCount,
        disbursedAmountIdr: c.disbursedAmountIdr ?? 0,
        donorsCount,
        progressPercent: Math.min(100, Math.round((collectedAmountIdr / c.targetAmountIdr) * 100)),
        disbursementReports: c.disbursementReports ?? [],
        paymentGatewayActive: qrisActive,
        qrisStaticAvailable: qrisStaticReady,
      };
    });
  }

  async getCampaignDetail(slug: string) {
    const campaign = await this.campaignModel
      .findOne({ slug, status: 'active' })
      .lean()
      .exec();
    if (!campaign) {
      throw new NotFoundException('Kampanye sedekah tidak ditemukan atau sudah berakhir.');
    }

    const seedMeta = SEED_CAMPAIGNS.find((s) => s.slug === campaign.slug);
    let collectedAmountIdr = 0;
    let donorsCount = 0;
    let pendingAmountIdr = 0;
    let pendingCount = 0;
    let recentDonors: Array<{
      id: string;
      donorName: string;
      isAnonymous: boolean;
      amountIdr: number;
      doaMessage: string | null;
      paidAt: string | null;
    }> = [];

    if (typeof this.donationModel.aggregate === 'function') {
      const stats = await this.donationModel
        .aggregate<{
          _id: string;
          total: number;
          count: number;
        }>([
          { $match: { campaignId: campaign._id, paymentStatus: { $in: ['verified_paid', 'pending'] } } },
          { $group: { _id: '$paymentStatus', total: { $sum: '$amountIdr' }, count: { $sum: 1 } } },
        ])
        .exec();

      for (const row of stats) {
        if (row._id === 'verified_paid') {
          collectedAmountIdr = row.total;
          donorsCount = row.count;
        } else if (row._id === 'pending') {
          pendingAmountIdr = row.total;
          pendingCount = row.count;
        }
      }

      const donorRows = await this.donationModel
        .aggregate<{
          _id: Types.ObjectId;
          isAnonymous: boolean;
          amountIdr: number;
          doaMessage?: string | null;
          paidAt?: Date | null;
          createdAt?: Date | null;
          donorUser?: Array<{ name?: string }>;
        }>([
          { $match: { campaignId: campaign._id, paymentStatus: 'verified_paid' } },
          { $sort: { paidAt: -1, createdAt: -1 } },
          { $limit: 20 },
          {
            $lookup: {
              from: 'users',
              localField: 'userId',
              foreignField: '_id',
              pipeline: [{ $project: { name: 1 } }],
              as: 'donorUser',
            },
          },
        ])
        .exec();

      recentDonors = donorRows.map((d) => ({
        id: d._id.toString(),
        donorName: d.isAnonymous ? 'Hamba Allah' : (d.donorUser?.[0]?.name || 'Donatur SIRAJ'),
        isAnonymous: Boolean(d.isAnonymous),
        amountIdr: d.amountIdr,
        doaMessage: d.doaMessage ?? null,
        paidAt: (d.paidAt ?? d.createdAt)?.toISOString() ?? null,
      }));
    }

    const qrisActive = Boolean(this.shopeePayGateway?.isConfigured());
    const qrisStaticReady = Boolean(this.shopeePayGateway?.hasStaticQris?.());
    const merchantName = this.shopeePayGateway?.getMerchantName?.() ?? null;
    return {
      slug: campaign.slug,
      title: campaign.title,
      category: campaign.category,
      summary: campaign.summary,
      story: campaign.story || seedMeta?.story || campaign.summary,
      location: campaign.location || seedMeta?.location || 'Indonesia',
      partnerVerified: campaign.partnerVerified ?? true,
      deadlineLabel: campaign.deadlineLabel || seedMeta?.deadlineLabel || 'Program Berkelanjutan',
      impactExamples:
        campaign.impactExamples?.length ? campaign.impactExamples : (seedMeta?.impactExamples ?? []),
      fundAllocation:
        campaign.fundAllocation?.length ? campaign.fundAllocation : (seedMeta?.fundAllocation ?? []),
      highlights: campaign.highlights?.length ? campaign.highlights : (seedMeta?.highlights ?? []),
      beneficiaryInfo: campaign.beneficiaryInfo,
      partnerOrganization: campaign.partnerOrganization,
      targetAmountIdr: campaign.targetAmountIdr,
      collectedAmountIdr,
      pendingAmountIdr,
      pendingCount,
      disbursedAmountIdr: campaign.disbursedAmountIdr ?? 0,
      donorsCount,
      progressPercent: Math.min(100, Math.round((collectedAmountIdr / campaign.targetAmountIdr) * 100)),
      disbursementReports: campaign.disbursementReports ?? [],
      recentDonors,
      paymentChannelInfo: {
        qrisInstantAvailable: qrisActive,
        qrisStaticAvailable: qrisStaticReady,
        merchantName,
        provider: qrisActive
          ? ('shopeepay_gateway' as const)
          : qrisStaticReady
            ? ('qris_static' as const)
            : ('webhook' as const),
        supportedMethods:
          qrisActive || qrisStaticReady
            ? ['QRIS (ShopeePay, GoPay, OVO, DANA, LinkAja, BCA/BRI/Mandiri/BNI Mobile)']
            : ['Verifikasi Gateway Pembayaran Otomatis (Sedang Diaktifkan)'],
        note: qrisActive
          ? 'Kode QRIS unik dibuat otomatis oleh server. Status berubah menjadi TERVERIFIKASI begitu pembayaran terdeteksi.'
          : qrisStaticReady
            ? 'QRIS Dinamis ber-nominal tepat dibuat otomatis dari QRIS Statis merchant. Verifikasi mutasi otomatis akan aktif begitu server gateway ShopeePay dihubungkan.'
            : 'Permintaan donasi dan nomor referensi tetap tercatat aman di Riwayat Profil. Kanal QRIS pembayaran otomatis sedang menunggu aktivasi pada server.',
      },
    };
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

    const useShopeePay = Boolean(this.shopeePayGateway?.isConfigured());
    const useStaticQris = !useShopeePay && Boolean(this.shopeePayGateway?.hasStaticQris?.());
    if ((useShopeePay || useStaticQris) && this.shopeePayGateway) {
      return this.createShopeePayDonationIntent(
        userId,
        userRole,
        campaign,
        dto,
        meta,
        useShopeePay ? 'shopeepay_gateway' : 'qris_static',
      );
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
      baseAmountIdr: dto.amountIdr,
      uniqueCode: 0,
      paymentProvider: 'webhook',
      qrisUrl: null,
      qrisPayload: null,
      paymentExpiresAt: null,
      paymentStartUnix: null,
      activeAmountLock: null,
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
        paymentProvider: 'webhook',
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
      paymentProvider: 'webhook' as const,
      campaignTitle: campaign.title,
      baseAmountIdr: dto.amountIdr,
      uniqueCode: 0,
      amountIdr: donation.amountIdr,
      paymentStatus: donation.paymentStatus,
      disbursementStatus: donation.disbursementStatus,
      qrisUrl: null,
      qrisPayload: null,
      paymentExpiresAt: null,
      paymentInstruction:
        'Nomor referensi donasi Anda sudah tersimpan aman di Riwayat Profil. Kanal pembayaran QRIS otomatis saat ini belum aktif pada server, sehingga status masih MENUNGGU VERIFIKASI dan akan berubah menjadi TERVERIFIKASI otomatis begitu pembayaran terkonfirmasi oleh gateway resmi.',
    };
  }

  private async createShopeePayDonationIntent(
    userId: string,
    userRole: string,
    campaign: CampaignDocument,
    dto: CreateDonationDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
    providerMode: 'shopeepay_gateway' | 'qris_static' = 'shopeepay_gateway',
  ) {
    const gateway = this.shopeePayGateway!;
    const now = new Date();

    // Release expired locks so unique codes can be reused safely without collisions
    await this.donationModel
      .updateMany(
        {
          paymentProvider: { $in: ['shopeepay_gateway', 'qris_static'] },
          paymentStatus: 'pending',
          paymentExpiresAt: { $lte: now },
        },
        {
          $set: { paymentStatus: 'expired', activeAmountLock: null },
        },
      )
      .exec();

    const defaultExpiresAt = new Date(now.getTime() + gateway.expiryMinutes * 60_000);
    const startUnix = Math.floor(now.getTime() / 1000);

    // Reserve a unique payable amount (baseAmount + random unique code 1..999) via partial unique lock
    let donation: DonationDocument | null = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const uniqueCode = crypto.randomInt(1, 1000);
      const payableAmountIdr = dto.amountIdr + uniqueCode;
      const lockKey = String(payableAmountIdr);
      const paymentReference = `SDK-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(4)
        .toString('hex')
        .toUpperCase()}`;

      try {
        donation = await this.donationModel.create({
          paymentReference,
          userId: new Types.ObjectId(userId),
          campaignId: campaign._id,
          campaignTitle: campaign.title,
          amountIdr: payableAmountIdr,
          baseAmountIdr: dto.amountIdr,
          uniqueCode,
          paymentProvider: providerMode,
          qrisUrl: null,
          qrisPayload: null,
          paymentExpiresAt: defaultExpiresAt,
          paymentStartUnix: startUnix,
          activeAmountLock: lockKey,
          currency: 'IDR',
          isRecurring: Boolean(dto.isRecurring),
          isAnonymous: Boolean(dto.isAnonymous),
          doaMessage: dto.doaMessage?.trim() || null,
          paymentStatus: 'pending',
          disbursementStatus: 'awaiting_payment',
        });
        break;
      } catch (err: unknown) {
        if ((err as { code?: number })?.code === 11000) {
          continue;
        }
        throw err;
      }
    }

    if (!donation) {
      throw new ConflictException(
        'Sedang banyak transaksi dengan nominal serupa. Silakan ubah nominal sedikit dan coba lagi.',
      );
    }

    let qrisResult;
    try {
      qrisResult = await gateway.createQris(donation.amountIdr);
    } catch (err) {
      await this.donationModel
        .updateOne(
          { _id: donation._id, paymentStatus: 'pending' },
          { $set: { paymentStatus: 'failed', activeAmountLock: null } },
        )
        .exec();
      throw err;
    }

    donation.qrisUrl = qrisResult.qrisUrl;
    donation.qrisPayload = qrisResult.qrisPayload ?? null;
    donation.paymentExpiresAt = qrisResult.expiresAt;
    await donation.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'DONATION_INTENT_CREATED',
      module: 'smart-sedekah',
      resourceType: 'Donation',
      resourceId: donation._id.toString(),
      after: {
        paymentReference: donation.paymentReference,
        paymentProvider: providerMode,
        campaignSlug: campaign.slug,
        baseAmountIdr: donation.baseAmountIdr,
        uniqueCode: donation.uniqueCode,
        amountIdr: donation.amountIdr,
        paymentStatus: 'pending',
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      id: donation._id.toString(),
      paymentReference: donation.paymentReference,
      paymentProvider: providerMode,
      campaignTitle: campaign.title,
      baseAmountIdr: donation.baseAmountIdr ?? dto.amountIdr,
      uniqueCode: donation.uniqueCode,
      amountIdr: donation.amountIdr,
      paymentStatus: donation.paymentStatus,
      disbursementStatus: donation.disbursementStatus,
      qrisUrl: donation.qrisUrl,
      qrisPayload: donation.qrisPayload ?? null,
      merchantName: qrisResult.merchantName ?? null,
      paymentExpiresAt: donation.paymentExpiresAt?.toISOString() ?? null,
      paymentInstruction:
        providerMode === 'shopeepay_gateway'
          ? `Scan QRIS dengan nominal TEPAT Rp ${donation.amountIdr.toLocaleString('id-ID')} (termasuk kode unik Rp ${donation.uniqueCode}) sebelum batas waktu berakhir.`
          : `Scan QRIS Dinamis dengan nominal TEPAT Rp ${donation.amountIdr.toLocaleString('id-ID')} (termasuk kode unik Rp ${donation.uniqueCode}). Verifikasi mutasi otomatis akan aktif setelah server gateway ShopeePay terhubung.`,
    };
  }

  /**
   * Server-side payment verification against the configured ShopeePay QRIS gateway.
   * Enforces owner check, exact payable amount match, MongoDB unique `providerEventId`
   * anti-double-claim, and atomic conditional status transition (`pending -> verified_paid`).
   */
  async checkShopeePayDonationPayment(
    userId: string,
    userRole: string,
    donationId: string,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(donationId)) {
      throw new BadRequestException('ID donasi tidak valid.');
    }

    const donation = await this.donationModel.findById(donationId).exec();
    if (!donation) {
      throw new NotFoundException('Data donasi tidak ditemukan.');
    }

    if (donation.userId.toString() !== userId) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.High,
        eventType: 'UNAUTHORIZED_ACCESS',
        userId,
        summary: `Percobaan cek status donasi milik pengguna lain (${donation.paymentReference}).`,
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new ForbiddenException('Anda tidak memiliki akses ke transaksi donasi ini.');
    }

    if (donation.paymentStatus === 'verified_paid') {
      return {
        paid: true,
        alreadyVerified: true,
        paymentReference: donation.paymentReference,
        paymentStatus: donation.paymentStatus,
        disbursementStatus: donation.disbursementStatus,
        baseAmountIdr: donation.baseAmountIdr ?? donation.amountIdr,
        uniqueCode: donation.uniqueCode ?? 0,
        amountIdr: donation.amountIdr,
        providerTransactionId: donation.providerTransactionId,
        providerIssuer: donation.providerIssuer,
        paidAt: donation.paidAt?.toISOString() ?? null,
        message: 'Pembayaran sedekah Anda sudah terverifikasi.',
      };
    }

    if (donation.paymentStatus === 'expired' || donation.paymentStatus === 'failed') {
      return {
        paid: false,
        paymentReference: donation.paymentReference,
        paymentStatus: donation.paymentStatus,
        disbursementStatus: donation.disbursementStatus,
        message:
          donation.paymentStatus === 'expired'
            ? 'Batas waktu pembayaran QRIS telah berakhir.'
            : 'Permintaan pembayaran ini tidak dapat dilanjutkan.',
      };
    }

    if (
      !['shopeepay_gateway', 'qris_static'].includes(donation.paymentProvider) ||
      !this.shopeePayGateway?.isConfigured()
    ) {
      return {
        paid: false,
        paymentReference: donation.paymentReference,
        paymentStatus: donation.paymentStatus,
        disbursementStatus: donation.disbursementStatus,
        message: 'Status pembayaran akan diperbarui otomatis setelah verifikasi gateway dikonfirmasi.',
      };
    }

    const nowMs = Date.now();
    const expiresAtMs = donation.paymentExpiresAt?.getTime() ?? null;
    // Allow a small 2-minute grace window so payments completed just before expiry can still settle
    if (expiresAtMs !== null && nowMs > expiresAtMs + 2 * 60_000) {
      await this.donationModel
        .updateOne(
          { _id: donation._id, paymentStatus: 'pending' },
          { $set: { paymentStatus: 'expired', activeAmountLock: null } },
        )
        .exec();
      return {
        paid: false,
        paymentReference: donation.paymentReference,
        paymentStatus: 'expired',
        disbursementStatus: donation.disbursementStatus,
        message: 'Batas waktu pembayaran QRIS telah berakhir. Silakan buat transaksi baru.',
      };
    }

    const createdAtUnix = Math.floor(
      (((donation as unknown as { createdAt?: Date }).createdAt?.getTime()) ?? nowMs) / 1000,
    );
    const startTimeUnix = Math.max(0, (donation.paymentStartUnix ?? createdAtUnix) - 60);

    const check = await this.shopeePayGateway.checkPayment(donation.amountIdr, startTimeUnix);
    if (!check.paid || !check.transaction) {
      if (expiresAtMs !== null && nowMs >= expiresAtMs) {
        await this.donationModel
          .updateOne(
            { _id: donation._id, paymentStatus: 'pending' },
            { $set: { paymentStatus: 'expired', activeAmountLock: null } },
          )
          .exec();
        return {
          paid: false,
          paymentReference: donation.paymentReference,
          paymentStatus: 'expired',
          disbursementStatus: donation.disbursementStatus,
          message: 'Batas waktu pembayaran QRIS telah berakhir dan pembayaran belum terdeteksi.',
        };
      }
      return {
        paid: false,
        paymentReference: donation.paymentReference,
        paymentStatus: 'pending',
        disbursementStatus: donation.disbursementStatus,
        message: 'Pembayaran belum terdeteksi. Jika sudah transfer, tunggu beberapa detik lalu cek ulang.',
      };
    }

    const tx = check.transaction;
    if (!['success', 'paid', 'completed', 'settled'].includes(tx.status)) {
      return {
        paid: false,
        paymentReference: donation.paymentReference,
        paymentStatus: 'pending',
        disbursementStatus: donation.disbursementStatus,
        message: 'Pembayaran masih diproses. Silakan cek kembali sebentar lagi.',
      };
    }

    if (tx.amount !== donation.amountIdr) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Critical,
        eventType: 'PAYMENT_AMOUNT_MISMATCH',
        userId,
        summary: `Nominal verifikasi QRIS (${tx.amount}) tidak cocok dengan donasi server (${donation.amountIdr}).`,
        details: { paymentReference: donation.paymentReference },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new BadRequestException('Nominal pembayaran tidak sesuai dengan catatan transaksi.');
    }

    const providerEventId = `shopeepay:${tx.transactionId}`;
    const evidenceHash = sha256Hex(
      canonicalStringify({
        provider: 'shopeepay_gateway',
        transactionId: tx.transactionId,
        amount: tx.amount,
        issuer: tx.issuer ?? null,
        paymentReference: donation.paymentReference,
      }),
    );

    try {
      await this.paymentEventModel.create({
        providerEventId,
        paymentReference: donation.paymentReference,
        eventStatus: 'paid',
        verifiedAmountIdr: donation.amountIdr,
        signatureHash: evidenceHash,
        processedAt: new Date(),
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        const refreshed = await this.donationModel.findById(donation._id).exec();
        if (
          refreshed &&
          refreshed.paymentStatus === 'verified_paid' &&
          refreshed.providerTransactionId === tx.transactionId
        ) {
          return {
            paid: true,
            alreadyVerified: true,
            paymentReference: refreshed.paymentReference,
            paymentStatus: refreshed.paymentStatus,
            disbursementStatus: refreshed.disbursementStatus,
            baseAmountIdr: refreshed.baseAmountIdr ?? refreshed.amountIdr,
            uniqueCode: refreshed.uniqueCode ?? 0,
            amountIdr: refreshed.amountIdr,
            providerTransactionId: refreshed.providerTransactionId,
            providerIssuer: refreshed.providerIssuer,
            paidAt: refreshed.paidAt?.toISOString() ?? null,
            message: 'Pembayaran sedekah Anda sudah terverifikasi.',
          };
        }

        await this.securityService.recordEvent({
          severity: SecuritySeverity.High,
          eventType: 'DUPLICATE_PAYMENT_WEBHOOK_REJECTED',
          userId,
          summary: `Percobaan klaim ulang transaksi QRIS (${providerEventId}) ditolak.`,
          details: { paymentReference: donation.paymentReference },
          ipAddress: meta.ip,
          userAgent: meta.ua,
          correlationId: meta.correlationId,
        });
        return {
          paid: false,
          paymentReference: donation.paymentReference,
          paymentStatus: donation.paymentStatus,
          disbursementStatus: donation.disbursementStatus,
          message: 'Transaksi pembayaran tersebut sudah pernah digunakan.',
        };
      }
      throw err;
    }

    const updated = await this.donationModel
      .findOneAndUpdate(
        { _id: donation._id, paymentStatus: 'pending' },
        {
          $set: {
            paymentStatus: 'verified_paid',
            disbursementStatus: 'awaiting_disbursement',
            providerTransactionId: tx.transactionId,
            providerIssuer: tx.issuer,
            paidAt: new Date(),
            activeAmountLock: null,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      const latest = await this.donationModel.findById(donation._id).exec();
      return {
        paid: latest?.paymentStatus === 'verified_paid',
        alreadyVerified: true,
        paymentReference: donation.paymentReference,
        paymentStatus: latest?.paymentStatus ?? donation.paymentStatus,
        disbursementStatus: latest?.disbursementStatus ?? donation.disbursementStatus,
        baseAmountIdr: latest?.baseAmountIdr ?? donation.baseAmountIdr ?? donation.amountIdr,
        uniqueCode: latest?.uniqueCode ?? donation.uniqueCode ?? 0,
        amountIdr: latest?.amountIdr ?? donation.amountIdr,
        providerTransactionId: latest?.providerTransactionId ?? tx.transactionId,
        providerIssuer: latest?.providerIssuer ?? tx.issuer,
        paidAt: latest?.paidAt?.toISOString() ?? null,
        message: 'Pembayaran sedekah Anda sudah terverifikasi.',
      };
    }

    await this.campaignModel
      .updateOne(
        { _id: updated.campaignId },
        { $inc: { collectedAmountIdr: updated.amountIdr, donorsCount: 1 } },
      )
      .exec();

    await this.notificationsService.notifyUser({
      userId: updated.userId.toString(),
      category: NotificationCategory.Transaction,
      title: 'Sedekah Terverifikasi',
      body: `Alhamdulillah, donasi Rp ${updated.amountIdr.toLocaleString('id-ID')} untuk "${updated.campaignTitle}" telah terverifikasi (Ref: ${updated.paymentReference}).`,
      isSensitive: true,
      lockScreenPreview: 'Status sedekah Anda telah terverifikasi di SIRAJ.',
    });

    await this.auditService.record({
      actorId: 'shopeepay-gateway-poll',
      actorRole: userRole || 'system',
      action: 'DONATION_PAYMENT_STATUS_VERIFIED',
      module: 'smart-sedekah',
      resourceType: 'Donation',
      resourceId: updated._id.toString(),
      before: { paymentStatus: 'pending' },
      after: {
        paymentStatus: updated.paymentStatus,
        disbursementStatus: updated.disbursementStatus,
        providerEventId,
        providerIssuer: tx.issuer,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      paid: true,
      alreadyVerified: false,
      paymentReference: updated.paymentReference,
      paymentStatus: updated.paymentStatus,
      disbursementStatus: updated.disbursementStatus,
      baseAmountIdr: updated.baseAmountIdr ?? updated.amountIdr,
      uniqueCode: updated.uniqueCode ?? 0,
      amountIdr: updated.amountIdr,
      providerTransactionId: updated.providerTransactionId,
      providerIssuer: updated.providerIssuer,
      paidAt: updated.paidAt?.toISOString() ?? null,
      message: `Alhamdulillah, pembayaran terverifikasi${tx.issuer ? ` melalui ${tx.issuer}` : ''}!`,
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
      donation.activeAmountLock = null;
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
      donation.activeAmountLock = null;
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
        paymentProvider: d.paymentProvider ?? 'webhook',
        campaignTitle: d.campaignTitle,
        baseAmountIdr: d.baseAmountIdr ?? d.amountIdr,
        uniqueCode: d.uniqueCode ?? 0,
        amountIdr: d.amountIdr,
        paymentStatus: d.paymentStatus,
        disbursementStatus: d.disbursementStatus,
        qrisUrl: d.qrisUrl ?? null,
        qrisPayload: d.qrisPayload ?? null,
        paymentExpiresAt: d.paymentExpiresAt ?? null,
        providerTransactionId: d.providerTransactionId ?? null,
        providerIssuer: d.providerIssuer ?? null,
        isAnonymous: Boolean(d.isAnonymous),
        doaMessage: d.doaMessage ?? null,
        isRecurring: d.isRecurring,
        paidAt: d.paidAt,
        createdAt: (d as unknown as { createdAt?: Date }).createdAt,
      })),
      pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
    };
  }
}
