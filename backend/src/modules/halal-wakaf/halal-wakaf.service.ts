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
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  HalalProduct,
  HalalProductDocument,
  HalalReport,
  HalalReportDocument,
  WakafContribution,
  WakafContributionDocument,
  WakafProject,
  WakafProjectDocument,
} from './schemas/halal-wakaf.schema';
import { PaymentEvent, PaymentEventDocument } from '../sedekah/schemas/payment-event.schema';
import { ShopeePayGatewayService } from '../sedekah/shopeepay-gateway.service';
import { CreateWakafContributionDto, ReportHalalProductDto } from './dto/halal-wakaf.dto';
import { AuditService } from '../audit/audit.service';
import { canonicalStringify, sha256Hex } from '../../common/utils/crypto.util';

const SEED_HALAL_PRODUCTS = [
  {
    certificateNumber: 'ID00410000192830124',
    productName: 'Susu Kurma Madu Nusantara 250ml',
    producer: 'PT Berkah Pangan Halal Indonesia',
    category: 'Minuman',
    certificationStatus: 'certified' as const,
    issuingAuthority: 'BPJPH Kemenag RI (Fatwa MUI)',
    validUntil: new Date('2028-12-31'),
    ingredients: ['Susu segar', 'Ekstrak kurma alami', 'Madu murni', 'Air mineral'],
  },
  {
    certificateNumber: 'ID00410000284910524',
    productName: 'Mi Instan Organik Rempah Nusantara',
    producer: 'PT Sehat Pangan Syariah',
    category: 'Makanan',
    certificationStatus: 'certified' as const,
    issuingAuthority: 'BPJPH Kemenag RI (Fatwa MUI)',
    validUntil: new Date('2029-06-30'),
    ingredients: ['Tepung terigu', 'Bumbu rempah alami', 'Minyak nabati sawit'],
  },
  {
    certificateNumber: 'ID00310000091230822',
    productName: 'Krim Pelembap Habbatussauda',
    producer: 'CV Kosmetik Thayyib Alami',
    category: 'Kosmetik',
    certificationStatus: 'certified' as const,
    issuingAuthority: 'BPJPH Kemenag RI (LPPOM MUI)',
    validUntil: new Date('2027-08-15'),
    ingredients: ['Aqua', 'Nigella Sativa Seed Oil', 'Glycerin Nabati', 'Vitamin E'],
  },
];

const SEED_WAKAF_PROJECTS = [
  {
    slug: 'wakaf-klinik-ibu-anak',
    title: 'Wakaf Produktif Klinik Kesehatan Ibu & Anak',
    wakafType: 'wakaf_kesehatan' as const,
    nazhirName: 'Nazhir Wakaf Amanah Nusantara',
    bwiRegistrationNumber: 'BWI-3.3.00214',
    summary: 'Pembangunan fasilitas kesehatan terjangkau berbasis wakaf produktif dengan layanan gratis bagi kaum dhuafa.',
    story:
      'Berbeda dengan sedekah konsumtif yang habis sekali pakai, aset wakaf ini dijaga pokoknya agar terus beroperasi melayani masyarakat sepanjang masa.\n\nMelalui Klinik Kesehatan Ibu & Anak berbasis wakaf produktif, layanan berbayar yang terjangkau bagi pasien mampu mensubsidi penuh pemeriksaan kehamilan, persalinan, dan imunisasi dasar bagi ibu & anak dari keluarga dhuafa.\n\nNazhir yang terdaftar resmi di BWI mengelola aset secara transparan dan setiap kontribusi wakaf uang tercatat dengan nomor referensi permanen di akun SIRAJ Anda.',
    location: 'Jawa Barat & Banten',
    akadType: 'Wakaf Uang / Mu’abbad (Abadi)',
    beneficiaryInfo: 'Ibu hamil, balita, dan keluarga prasejahtera di sekitar lokasi klinik mitra.',
    expectedImpact: 'Menyediakan layanan kesehatan primer berkelanjutan dari surplus operasional aset wakaf.',
    impactExamples: [
      { amountIdr: 50_000, label: 'Ikut membangun ruang pemeriksaan ibu & anak.' },
      { amountIdr: 100_000, label: 'Mendukung pengadaan peralatan medis dasar.' },
      { amountIdr: 500_000, label: 'Berkontribusi pada instalasi ruang tunggu & farmasi.' },
      { amountIdr: 1_000_000, label: 'Layak mendapatkan Sertifikat Wakaf Uang (SWU).' },
    ],
    fundAllocation: [
      { label: 'Pembangunan & Renovasi Klinik', percentage: 55, description: 'Struktur ruang periksa, persalinan dasar, dan sanitasi medis.' },
      { label: 'Peralatan Kesehatan Utama', percentage: 25, description: 'Alat pemeriksaan ibu hamil, timbangan bayi, dan sterilisator.' },
      { label: 'Modal Awal Operasional & Obat', percentage: 12, description: 'Stok obat esensial dan kesiapan layanan perdana.' },
      { label: 'Pengelolaan & Pelaporan Nazhir', percentage: 8, description: 'Sesuai batas amanah pengelola wakaf dan audit berkala.' },
    ],
    highlights: [
      'Pokok wakaf dijaga utuh dan terus menghasilkan manfaat jangka panjang.',
      'Kontribusi ≥ Rp 1.000.000 berstatus Layak Sertifikat Wakaf Uang.',
      'Total dana terverifikasi dihitung langsung dari MongoDB tanpa angka dummy.',
    ],
    targetAmountIdr: 500_000_000,
    collectedAmountIdr: 0,
    progressUpdates: [],
  },
  {
    slug: 'wakaf-sumur-pesantren',
    title: 'Wakaf Sumur Air Bersih & Panel Surya Pesantren',
    wakafType: 'wakaf_produktif' as const,
    nazhirName: 'Lembaga Wakaf Ekoteologi Indonesia',
    bwiRegistrationNumber: 'BWI-3.3.00489',
    summary: 'Penyediaan akses air bersih berkelanjutan bertenaga surya untuk 10 pesantren di daerah rawan kekeringan.',
    story:
      'Banyak pesantren di kawasan perbukitan dan pesisir mengalami krisis air bersih saat musim kemarau panjang serta terbebani biaya listrik pompa.\n\nProgram Wakaf Sumur Air Bersih & Panel Surya menggabungkan dua amal jariyah sekaligus: akses air bersih untuk berwudu/MCK santri serta energi surya ramah lingkungan agar operasional pompa hemat biaya dan minim emisi.\n\nSetiap wakaf Anda tercatat rapi dengan nomor referensi unik dan status yang dipisahkan secara jujur antara menunggu pembayaran dan terverifikasi.',
    location: '10 Pesantren Daerah Rawan Kekeringan',
    akadType: 'Wakaf Produktif Ekoteologi (Abadi)',
    beneficiaryInfo: 'Santri, asatidz, dan warga sekitar 10 pesantren mitra.',
    expectedImpact: 'Mengurangi beban listrik pompa sekaligus menyediakan sumber air bersih mandiri sepanjang tahun.',
    impactExamples: [
      { amountIdr: 50_000, label: 'Mendukung sambungan pipa air bersih santri.' },
      { amountIdr: 100_000, label: 'Ikut mendanai media filtrasi air wudu pesantren.' },
      { amountIdr: 500_000, label: 'Berkontribusi pada modul panel surya pompa air.' },
      { amountIdr: 1_000_000, label: 'Layak mendapatkan Sertifikat Wakaf Uang (SWU).' },
    ],
    fundAllocation: [
      { label: 'Pengeboran Sumur & Menara Air', percentage: 50, description: 'Geolistrik, pengeboran, tandon, dan jaringan pipa.' },
      { label: 'Sistem Panel Surya & Inverter', percentage: 30, description: 'Panel surya hemat energi untuk menggerakkan pompa air.' },
      { label: 'Filtrasi & Uji Kualitas Air', percentage: 12, description: 'Unit filter air bersih dan pemeliharaan berkala.' },
      { label: 'Pengelolaan & Pelaporan Nazhir', percentage: 8, description: 'Monitoring lapangan dan laporan transparansi wakif.' },
    ],
    highlights: [
      'Aset wakaf memadukan manfaat air bersih dan energi terbarukan.',
      'Dikelola oleh nazhir terdaftar BWI dengan riwayat transparan.',
      'Setiap transaksi terpisah jelas antara pending dan verified_paid.',
    ],
    targetAmountIdr: 250_000_000,
    collectedAmountIdr: 0,
    progressUpdates: [],
  },
];

@Injectable()
export class HalalWakafService implements OnModuleInit {
  private readonly logger = new Logger(HalalWakafService.name);

  constructor(
    @InjectModel(HalalProduct.name) private readonly halalModel: Model<HalalProductDocument>,
    @InjectModel(HalalReport.name) private readonly halalReportModel: Model<HalalReportDocument>,
    @InjectModel(WakafProject.name) private readonly wakafProjectModel: Model<WakafProjectDocument>,
    @InjectModel(WakafContribution.name)
    private readonly wakafContributionModel: Model<WakafContributionDocument>,
    private readonly auditService: AuditService,
    @Optional() private readonly shopeePayGateway?: ShopeePayGatewayService,
    @Optional()
    @InjectModel(PaymentEvent.name)
    private readonly paymentEventModel?: Model<PaymentEventDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const p of SEED_HALAL_PRODUCTS) {
        await this.halalModel
          .updateOne({ certificateNumber: p.certificateNumber }, { $setOnInsert: p }, { upsert: true })
          .exec();
      }
      for (const w of SEED_WAKAF_PROJECTS) {
        await this.wakafProjectModel
          .updateOne({ slug: w.slug }, { $setOnInsert: w }, { upsert: true })
          .exec();
        await this.wakafProjectModel
          .updateOne(
            { slug: w.slug, $or: [{ story: { $exists: false } }, { story: '' }] },
            {
              $set: {
                story: w.story,
                location: w.location,
                akadType: w.akadType,
                beneficiaryInfo: w.beneficiaryInfo,
                expectedImpact: w.expectedImpact,
                impactExamples: w.impactExamples,
                fundAllocation: w.fundAllocation,
                highlights: w.highlights,
              },
            },
          )
          .exec();
      }
      // Clear legacy demo progress updates on default seed wakaf projects
      await this.wakafProjectModel
        .updateMany(
          {
            slug: { $in: SEED_WAKAF_PROJECTS.map((p) => p.slug) },
            progressUpdates: {
              $in: [
                'Pengadaan lahan & izin operasional selesai.',
                '4 titik sumur bor & panel surya telah beroperasi melayani 1.400 santri.',
              ],
            },
          },
          { $set: { collectedAmountIdr: 0, progressUpdates: [] } },
        )
        .exec();
    } catch (err) {
      this.logger.warn(`Skipping halal/wakaf seed: ${(err as Error).message}`);
    }
  }

  async searchHalalProducts(query?: string, category?: string) {
    const docs = await this.halalModel.find().lean().exec();
    const list = docs.length > 0 ? docs : SEED_HALAL_PRODUCTS;
    const q = (query || '').trim().toLowerCase();

    const filtered = list.filter((p) => {
      if (category && category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.certificateNumber.toLowerCase().includes(q) ||
        p.producer.toLowerCase().includes(q)
      );
    });

    // Live real-world product/ingredient reference via Open Food Facts Indonesia (NOT halal certification!)
    let externalReferences: Array<{
      barcode: string;
      productName: string;
      brand: string;
      ingredientsText: string;
      source: string;
    }> = [];
    if (q.length >= 3) {
      try {
        const url = `https://id.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query!.trim())}&search_simple=1&action=process&json=1&page_size=5&fields=code,product_name,brands,ingredients_text`;
        const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (res.ok) {
          const json = (await res.json()) as {
            products?: Array<{
              code?: string;
              product_name?: string;
              brands?: string;
              ingredients_text?: string;
            }>;
          };
          externalReferences = (json.products ?? [])
            .filter((p) => Boolean(p.product_name?.trim()))
            .slice(0, 5)
            .map((p) => ({
              barcode: String(p.code || ''),
              productName: String(p.product_name || '').trim(),
              brand: String(p.brands || 'Tidak tercantum').trim(),
              ingredientsText: String(p.ingredients_text || 'Komposisi belum tercatat di database publik.').trim().slice(0, 260),
              source: 'Open Food Facts (Referensi Komposisi — BUKAN Sertifikat Halal)',
            }));
        }
      } catch {
        // External lookup is optional & non-blocking
      }
    }

    return {
      aiClaimForbidden: true,
      verificationPolicy:
        'Status halal HANYA bersumber dari registri sertifikat resmi (BPJPH / MUI) dan TIDAK PERNAH diklaim secara otomatis hanya berdasarkan AI (PRD §4.3).',
      items: filtered,
      externalReferences,
    };
  }

  async listUserHalalReports(userId: string) {
    const docs = await this.halalReportModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      productName: d.productName,
      claimedCertificateNumber: d.claimedCertificateNumber,
      notes: d.notes,
      reviewStatus: d.reviewStatus,
      createdAt: (d as unknown as { createdAt?: Date }).createdAt,
    }));
  }

  async reportHalalProduct(userId: string, userRole: string, dto: ReportHalalProductDto) {
    const report = await this.halalReportModel.create({
      userId: new Types.ObjectId(userId),
      productName: dto.productName.trim(),
      claimedCertificateNumber: dto.claimedCertificateNumber?.trim() || null,
      notes: dto.notes.trim(),
      reviewStatus: 'queued_for_authority_check',
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'HALAL_PRODUCT_REPORTED',
      module: 'smart-halal',
      resourceType: 'HalalReport',
      resourceId: report._id.toString(),
      status: 'success',
    });

    return {
      id: report._id.toString(),
      reviewStatus: report.reviewStatus,
      message: 'Laporan produk dicatat untuk verifikasi silang terhadap registri resmi BPJPH/MUI.',
    };
  }

  // === Smart Wakaf ===
  async listWakafProjects() {
    const docs = await this.wakafProjectModel.find().lean().exec();
    const list = docs.length > 0 ? docs : SEED_WAKAF_PROJECTS;

    const verifiedMap = new Map<string, { total: number; count: number }>();
    const pendingMap = new Map<string, { total: number; count: number }>();
    if (typeof this.wakafContributionModel.aggregate === 'function') {
      const stats = await this.wakafContributionModel
        .aggregate<{
          _id: { projectSlug: string; paymentStatus: string };
          total: number;
          count: number;
        }>([
          { $match: { paymentStatus: { $in: ['verified_paid', 'pending'] } } },
          {
            $group: {
              _id: { projectSlug: '$projectSlug', paymentStatus: '$paymentStatus' },
              total: { $sum: '$amountIdr' },
              count: { $sum: 1 },
            },
          },
        ])
        .exec();
      for (const row of stats) {
        if (row._id.paymentStatus === 'verified_paid') {
          verifiedMap.set(row._id.projectSlug, { total: row.total, count: row.count });
        } else if (row._id.paymentStatus === 'pending') {
          pendingMap.set(row._id.projectSlug, { total: row.total, count: row.count });
        }
      }
    }

    const qrisActive = Boolean(this.shopeePayGateway?.isConfigured());
    const qrisStaticReady = Boolean(this.shopeePayGateway?.hasStaticQris?.());
    return list.map((w) => {
      const seedMeta = SEED_WAKAF_PROJECTS.find((p) => p.slug === w.slug);
      const realVerified = verifiedMap.get(w.slug);
      const realPending = pendingMap.get(w.slug);
      const collectedAmountIdr = realVerified?.total ?? 0;
      const pendingAmountIdr = realPending?.total ?? 0;
      const verifiedCount = realVerified?.count ?? 0;
      const contributionsCount = verifiedCount + (realPending?.count ?? 0);
      return {
        ...w,
        story: (w as { story?: string }).story || seedMeta?.story || w.summary,
        location: (w as { location?: string }).location || seedMeta?.location || 'Indonesia',
        akadType: (w as { akadType?: string }).akadType || seedMeta?.akadType || 'Wakaf Uang (Abadi)',
        beneficiaryInfo: (w as { beneficiaryInfo?: string }).beneficiaryInfo || seedMeta?.beneficiaryInfo || '',
        expectedImpact: (w as { expectedImpact?: string }).expectedImpact || seedMeta?.expectedImpact || '',
        impactExamples:
          ((w as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples?.length
            ? (w as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples
            : seedMeta?.impactExamples) ?? [],
        fundAllocation:
          ((w as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation?.length
            ? (w as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation
            : seedMeta?.fundAllocation) ?? [],
        highlights:
          ((w as { highlights?: string[] }).highlights?.length
            ? (w as { highlights?: string[] }).highlights
            : seedMeta?.highlights) ?? [],
        collectedAmountIdr,
        pendingAmountIdr,
        verifiedCount,
        contributionsCount,
        progressPercent: Math.min(100, Math.round((collectedAmountIdr / w.targetAmountIdr) * 100)),
        paymentGatewayActive: qrisActive,
        qrisStaticAvailable: qrisStaticReady,
      };
    });
  }

  async getWakafProjectDetail(slug: string) {
    const project = await this.wakafProjectModel.findOne({ slug }).lean().exec();
    const seedMeta = SEED_WAKAF_PROJECTS.find((p) => p.slug === slug);
    const resolved = project || seedMeta;
    if (!resolved) {
      throw new NotFoundException('Proyek wakaf tidak ditemukan.');
    }

    let collectedAmountIdr = 0;
    let verifiedCount = 0;
    let pendingAmountIdr = 0;
    let pendingCount = 0;
    let recentWakifs: Array<{
      id: string;
      wakifName: string;
      isAnonymous: boolean;
      amountIdr: number;
      wakifDoa: string | null;
      certificateEligible: boolean;
      paidAt: string | null;
    }> = [];

    if (typeof this.wakafContributionModel.aggregate === 'function') {
      const stats = await this.wakafContributionModel
        .aggregate<{ _id: string; total: number; count: number }>([
          { $match: { projectSlug: slug, paymentStatus: { $in: ['verified_paid', 'pending'] } } },
          { $group: { _id: '$paymentStatus', total: { $sum: '$amountIdr' }, count: { $sum: 1 } } },
        ])
        .exec();
      for (const row of stats) {
        if (row._id === 'verified_paid') {
          collectedAmountIdr = row.total;
          verifiedCount = row.count;
        } else if (row._id === 'pending') {
          pendingAmountIdr = row.total;
          pendingCount = row.count;
        }
      }

      const rows = await this.wakafContributionModel
        .aggregate<{
          _id: Types.ObjectId;
          isAnonymous?: boolean;
          amountIdr: number;
          wakifDoa?: string | null;
          certificateEligible: boolean;
          paidAt?: Date | null;
          createdAt?: Date | null;
          userDoc?: Array<{ name?: string }>;
        }>([
          { $match: { projectSlug: slug, paymentStatus: 'verified_paid' } },
          { $sort: { paidAt: -1, createdAt: -1 } },
          { $limit: 20 },
          {
            $lookup: {
              from: 'users',
              localField: 'userId',
              foreignField: '_id',
              pipeline: [{ $project: { name: 1 } }],
              as: 'userDoc',
            },
          },
        ])
        .exec();

      recentWakifs = rows.map((r) => ({
        id: r._id.toString(),
        wakifName: r.isAnonymous ? 'Hamba Allah' : (r.userDoc?.[0]?.name || 'Wakif SIRAJ'),
        isAnonymous: Boolean(r.isAnonymous),
        amountIdr: r.amountIdr,
        wakifDoa: r.wakifDoa ?? null,
        certificateEligible: Boolean(r.certificateEligible),
        paidAt: (r.paidAt ?? r.createdAt)?.toISOString() ?? null,
      }));
    }

    const qrisActive = Boolean(this.shopeePayGateway?.isConfigured());
    const qrisStaticReady = Boolean(this.shopeePayGateway?.hasStaticQris?.());
    const merchantName = this.shopeePayGateway?.getMerchantName?.() ?? null;
    return {
      slug: resolved.slug,
      title: resolved.title,
      wakafType: resolved.wakafType,
      nazhirName: resolved.nazhirName,
      bwiRegistrationNumber: resolved.bwiRegistrationNumber,
      summary: resolved.summary,
      story: (resolved as { story?: string }).story || seedMeta?.story || resolved.summary,
      location: (resolved as { location?: string }).location || seedMeta?.location || 'Indonesia',
      akadType: (resolved as { akadType?: string }).akadType || seedMeta?.akadType || 'Wakaf Uang (Abadi)',
      beneficiaryInfo: (resolved as { beneficiaryInfo?: string }).beneficiaryInfo || seedMeta?.beneficiaryInfo || '',
      expectedImpact: (resolved as { expectedImpact?: string }).expectedImpact || seedMeta?.expectedImpact || '',
      impactExamples:
        (resolved as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples?.length
          ? (resolved as { impactExamples?: Array<{ amountIdr: number; label: string }> }).impactExamples!
          : (seedMeta?.impactExamples ?? []),
      fundAllocation:
        (resolved as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation?.length
          ? (resolved as { fundAllocation?: Array<{ label: string; percentage: number; description: string }> }).fundAllocation!
          : (seedMeta?.fundAllocation ?? []),
      highlights:
        (resolved as { highlights?: string[] }).highlights?.length
          ? (resolved as { highlights?: string[] }).highlights!
          : (seedMeta?.highlights ?? []),
      targetAmountIdr: resolved.targetAmountIdr,
      collectedAmountIdr,
      verifiedCount,
      pendingAmountIdr,
      pendingCount,
      contributionsCount: verifiedCount + pendingCount,
      progressPercent: Math.min(100, Math.round((collectedAmountIdr / resolved.targetAmountIdr) * 100)),
      progressUpdates: resolved.progressUpdates ?? [],
      recentWakifs,
      paymentChannelInfo: {
        qrisInstantAvailable: qrisActive,
        qrisStaticAvailable: qrisStaticReady,
        merchantName,
        provider: qrisActive
          ? ('shopeepay_gateway' as const)
          : qrisStaticReady
            ? ('qris_static' as const)
            : ('webhook' as const),
        note: qrisActive
          ? 'Kode QRIS ShopeePay dibuat otomatis oleh server. Status berubah TERVERIFIKASI begitu pembayaran terdeteksi.'
          : qrisStaticReady
            ? 'QRIS Dinamis ber-nominal tepat dibuat otomatis dari QRIS Statis merchant. Verifikasi mutasi otomatis akan aktif begitu server gateway ShopeePay dihubungkan.'
            : 'Ikrar dan nomor referensi wakaf tetap tersimpan aman di Profil. Kanal pembayaran QRIS otomatis sedang menunggu aktivasi pada server.',
      },
    };
  }

  async createWakafContribution(
    userId: string,
    userRole: string,
    dto: CreateWakafContributionDto,
  ) {
    const project = await this.wakafProjectModel.findOne({ slug: dto.projectSlug }).exec();
    const fallbackProject = SEED_WAKAF_PROJECTS.find((p) => p.slug === dto.projectSlug);
    const resolvedTitle = project?.title || fallbackProject?.title;
    if (!resolvedTitle) throw new NotFoundException('Proyek wakaf tidak ditemukan.');

    const useShopeePay = Boolean(this.shopeePayGateway?.isConfigured());
    const useStaticQris = !useShopeePay && Boolean(this.shopeePayGateway?.hasStaticQris?.());
    if ((useShopeePay || useStaticQris) && this.shopeePayGateway) {
      const providerMode = useShopeePay ? ('shopeepay_gateway' as const) : ('qris_static' as const);
      const now = new Date();
      await this.wakafContributionModel
        .updateMany(
          {
            paymentProvider: { $in: ['shopeepay_gateway', 'qris_static'] },
            paymentStatus: 'pending',
            paymentExpiresAt: { $lte: now },
          },
          { $set: { paymentStatus: 'expired', activeAmountLock: null } },
        )
        .exec();

      const defaultExpiresAt = new Date(now.getTime() + this.shopeePayGateway.expiryMinutes * 60_000);
      const startUnix = Math.floor(now.getTime() / 1000);
      let doc: WakafContributionDocument | null = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        const uniqueCode = crypto.randomInt(1, 1000);
        const payableAmountIdr = dto.amountIdr + uniqueCode;
        const wakafReference = `WKF-${Date.now().toString(36).toUpperCase()}-${crypto
          .randomBytes(3)
          .toString('hex')
          .toUpperCase()}`;
        try {
          doc = await this.wakafContributionModel.create({
            wakafReference,
            userId: new Types.ObjectId(userId),
            projectSlug: dto.projectSlug,
            projectTitle: resolvedTitle,
            amountIdr: payableAmountIdr,
            baseAmountIdr: dto.amountIdr,
            uniqueCode,
            paymentProvider: providerMode,
            qrisUrl: null,
            qrisPayload: null,
            paymentExpiresAt: defaultExpiresAt,
            paymentStartUnix: startUnix,
            activeAmountLock: String(payableAmountIdr),
            isAnonymous: Boolean(dto.isAnonymous),
            wakifDoa: dto.wakifDoa?.trim() || null,
            paymentStatus: 'pending',
            certificateEligible: dto.amountIdr >= 1_000_000,
          });
          break;
        } catch (err: unknown) {
          if ((err as { code?: number })?.code === 11000) continue;
          throw err;
        }
      }

      if (!doc) {
        throw new ConflictException(
          'Sedang banyak transaksi wakaf dengan nominal serupa. Silakan ubah nominal sedikit dan coba lagi.',
        );
      }

      let qrisResult;
      try {
        qrisResult = await this.shopeePayGateway.createQris(doc.amountIdr);
      } catch (err) {
        await this.wakafContributionModel
          .updateOne(
            { _id: doc._id, paymentStatus: 'pending' },
            { $set: { paymentStatus: 'failed', activeAmountLock: null } },
          )
          .exec();
        throw err;
      }

      doc.qrisUrl = qrisResult.qrisUrl;
      doc.qrisPayload = qrisResult.qrisPayload ?? null;
      doc.paymentExpiresAt = qrisResult.expiresAt;
      await doc.save();

      await this.auditService.record({
        actorId: userId,
        actorRole: userRole,
        action: 'WAKAF_CONTRIBUTION_CREATED',
        module: 'smart-wakaf',
        resourceType: 'WakafContribution',
        resourceId: doc._id.toString(),
        after: {
          wakafReference: doc.wakafReference,
          paymentProvider: providerMode,
          baseAmountIdr: doc.baseAmountIdr,
          uniqueCode: doc.uniqueCode,
          amountIdr: doc.amountIdr,
          paymentStatus: 'pending',
        },
        status: 'success',
      });

      return {
        id: doc._id.toString(),
        wakafReference: doc.wakafReference,
        paymentProvider: providerMode,
        projectTitle: resolvedTitle,
        baseAmountIdr: doc.baseAmountIdr ?? dto.amountIdr,
        uniqueCode: doc.uniqueCode ?? 0,
        amountIdr: doc.amountIdr,
        paymentStatus: doc.paymentStatus,
        certificateEligible: doc.certificateEligible,
        qrisUrl: doc.qrisUrl,
        qrisPayload: doc.qrisPayload ?? null,
        merchantName: qrisResult.merchantName ?? null,
        paymentExpiresAt: doc.paymentExpiresAt?.toISOString() ?? null,
        paymentInstruction:
          providerMode === 'shopeepay_gateway'
            ? `Scan QRIS ShopeePay dengan nominal TEPAT Rp ${doc.amountIdr.toLocaleString('id-ID')} (termasuk kode unik Rp ${doc.uniqueCode}) sebelum waktu berakhir.`
            : `Scan QRIS Dinamis dengan nominal TEPAT Rp ${doc.amountIdr.toLocaleString('id-ID')} (termasuk kode unik Rp ${doc.uniqueCode}). Verifikasi mutasi otomatis akan aktif setelah server gateway ShopeePay terhubung.`,
      };
    }

    const wakafReference = `WKF-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const doc = await this.wakafContributionModel.create({
      wakafReference,
      userId: new Types.ObjectId(userId),
      projectSlug: dto.projectSlug,
      projectTitle: resolvedTitle,
      amountIdr: dto.amountIdr,
      baseAmountIdr: dto.amountIdr,
      uniqueCode: 0,
      paymentProvider: 'webhook',
      isAnonymous: Boolean(dto.isAnonymous),
      wakifDoa: dto.wakifDoa?.trim() || null,
      paymentStatus: 'pending',
      certificateEligible: dto.amountIdr >= 1_000_000,
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'WAKAF_CONTRIBUTION_CREATED',
      module: 'smart-wakaf',
      resourceType: 'WakafContribution',
      resourceId: doc._id.toString(),
      after: { wakafReference, amountIdr: dto.amountIdr, paymentStatus: 'pending' },
      status: 'success',
    });

    return {
      id: doc._id.toString(),
      wakafReference,
      paymentProvider: 'webhook' as const,
      projectTitle: resolvedTitle,
      baseAmountIdr: dto.amountIdr,
      uniqueCode: 0,
      amountIdr: dto.amountIdr,
      paymentStatus: doc.paymentStatus,
      certificateEligible: doc.certificateEligible,
      qrisUrl: null,
      paymentExpiresAt: null,
      paymentInstruction:
        'Ikrar dan nomor referensi wakaf Anda sudah tersimpan aman di Riwayat Profil. Kanal QRIS pembayaran otomatis sedang menunggu aktivasi pada server.',
    };
  }

  async checkWakafPayment(userId: string, userRole: string, contributionId: string) {
    if (!Types.ObjectId.isValid(contributionId)) {
      throw new BadRequestException('ID kontribusi wakaf tidak valid.');
    }
    const doc = await this.wakafContributionModel.findById(contributionId).exec();
    if (!doc) {
      throw new NotFoundException('Catatan wakaf tidak ditemukan.');
    }
    if (doc.userId.toString() !== userId) {
      throw new ForbiddenException('Anda tidak memiliki akses ke transaksi wakaf ini.');
    }
    if (doc.paymentStatus === 'verified_paid') {
      return {
        paid: true,
        alreadyVerified: true,
        wakafReference: doc.wakafReference,
        paymentStatus: doc.paymentStatus,
        providerIssuer: doc.providerIssuer ?? null,
        providerTransactionId: doc.providerTransactionId ?? null,
        paidAt: doc.paidAt?.toISOString() ?? null,
        message: 'Pembayaran wakaf Anda sudah terverifikasi.',
      };
    }
    if (
      !['shopeepay_gateway', 'qris_static'].includes(doc.paymentProvider || '') ||
      !this.shopeePayGateway?.isConfigured()
    ) {
      return {
        paid: false,
        wakafReference: doc.wakafReference,
        paymentStatus: doc.paymentStatus,
        message: 'Kanal verifikasi QRIS otomatis belum aktif pada server.',
      };
    }

    const nowMs = Date.now();
    const expiresAtMs = doc.paymentExpiresAt?.getTime() ?? null;
    if (expiresAtMs !== null && nowMs > expiresAtMs + 2 * 60_000) {
      await this.wakafContributionModel
        .updateOne({ _id: doc._id, paymentStatus: 'pending' }, { $set: { paymentStatus: 'expired', activeAmountLock: null } })
        .exec();
      return {
        paid: false,
        wakafReference: doc.wakafReference,
        paymentStatus: 'expired',
        message: 'Batas waktu pembayaran QRIS wakaf telah berakhir.',
      };
    }

    const createdAtUnix = Math.floor(
      (((doc as unknown as { createdAt?: Date }).createdAt?.getTime()) ?? nowMs) / 1000,
    );
    const startTimeUnix = Math.max(0, (doc.paymentStartUnix ?? createdAtUnix) - 60);
    const check = await this.shopeePayGateway.checkPayment(doc.amountIdr, startTimeUnix);
    if (!check.paid || !check.transaction) {
      return {
        paid: false,
        wakafReference: doc.wakafReference,
        paymentStatus: 'pending',
        message: 'Pembayaran wakaf belum terdeteksi. Jika sudah bayar, tunggu beberapa detik lalu cek ulang.',
      };
    }

    const tx = check.transaction;
    if (!['success', 'paid', 'completed', 'settled'].includes(tx.status)) {
      return {
        paid: false,
        wakafReference: doc.wakafReference,
        paymentStatus: 'pending',
        message: 'Pembayaran wakaf masih diproses.',
      };
    }
    if (tx.amount !== doc.amountIdr) {
      throw new BadRequestException('Nominal pembayaran wakaf tidak sesuai.');
    }

    const providerEventId = `shopeepay:${tx.transactionId}`;
    if (this.paymentEventModel) {
      try {
        await this.paymentEventModel.create({
          providerEventId,
          paymentReference: doc.wakafReference,
          eventStatus: 'paid',
          verifiedAmountIdr: doc.amountIdr,
          signatureHash: sha256Hex(
            canonicalStringify({
              provider: 'shopeepay_gateway',
              module: 'smart-wakaf',
              transactionId: tx.transactionId,
              amount: tx.amount,
              wakafReference: doc.wakafReference,
            }),
          ),
          processedAt: new Date(),
        });
      } catch (err: unknown) {
        if ((err as { code?: number })?.code === 11000) {
          return {
            paid: false,
            wakafReference: doc.wakafReference,
            paymentStatus: doc.paymentStatus,
            message: 'Transaksi pembayaran tersebut sudah pernah diklaim sebelumnya.',
          };
        }
        throw err;
      }
    }

    const updated = await this.wakafContributionModel
      .findOneAndUpdate(
        { _id: doc._id, paymentStatus: 'pending' },
        {
          $set: {
            paymentStatus: 'verified_paid',
            providerTransactionId: tx.transactionId,
            providerIssuer: tx.issuer,
            paidAt: new Date(),
            activeAmountLock: null,
          },
        },
        { new: true },
      )
      .exec();

    if (updated) {
      await this.wakafProjectModel
        .updateOne({ slug: updated.projectSlug }, { $inc: { collectedAmountIdr: updated.amountIdr } })
        .exec();
      await this.auditService.record({
        actorId: 'shopeepay-gateway-poll',
        actorRole: userRole || 'system',
        action: 'WAKAF_PAYMENT_STATUS_VERIFIED',
        module: 'smart-wakaf',
        resourceType: 'WakafContribution',
        resourceId: updated._id.toString(),
        after: { paymentStatus: 'verified_paid', providerEventId, providerIssuer: tx.issuer },
        status: 'success',
      });
    }

    return {
      paid: true,
      alreadyVerified: !updated,
      wakafReference: doc.wakafReference,
      paymentStatus: 'verified_paid',
      providerIssuer: tx.issuer,
      providerTransactionId: tx.transactionId,
      paidAt: (updated?.paidAt ?? new Date()).toISOString(),
      message: `Alhamdulillah, wakaf terverifikasi${tx.issuer ? ` melalui ${tx.issuer}` : ''}!`,
    };
  }

  async listUserWakafContributions(userId: string) {
    const docs = await this.wakafContributionModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      wakafReference: d.wakafReference,
      projectSlug: d.projectSlug,
      projectTitle: d.projectTitle,
      baseAmountIdr: d.baseAmountIdr ?? d.amountIdr,
      uniqueCode: d.uniqueCode ?? 0,
      amountIdr: d.amountIdr,
      paymentProvider: d.paymentProvider ?? 'webhook',
      qrisUrl: d.qrisUrl ?? null,
      qrisPayload: d.qrisPayload ?? null,
      paymentExpiresAt: d.paymentExpiresAt ?? null,
      providerIssuer: d.providerIssuer ?? null,
      isAnonymous: Boolean(d.isAnonymous),
      wakifDoa: d.wakifDoa ?? null,
      paidAt: d.paidAt ?? null,
      paymentStatus: d.paymentStatus,
      certificateEligible: d.certificateEligible,
      createdAt: (d as unknown as { createdAt?: Date }).createdAt,
    }));
  }
}
