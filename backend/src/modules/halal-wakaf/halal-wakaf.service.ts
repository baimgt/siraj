import * as crypto from 'crypto';
import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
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
import { CreateWakafContributionDto, ReportHalalProductDto } from './dto/halal-wakaf.dto';
import { AuditService } from '../audit/audit.service';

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
    targetAmountIdr: 500_000_000,
    collectedAmountIdr: 235_000_000,
    progressUpdates: ['Pengadaan lahan & izin operasional selesai.', 'Pembangunan struktur lantai 1 mencapai 65%.'],
  },
  {
    slug: 'wakaf-sumur-pesantren',
    title: 'Wakaf Sumur Air Bersih & Panel Surya Pesantren',
    wakafType: 'wakaf_produktif' as const,
    nazhirName: 'Lembaga Wakaf Ekoteologi Indonesia',
    bwiRegistrationNumber: 'BWI-3.3.00489',
    summary: 'Penyediaan akses air bersih berkelanjutan bertenaga surya untuk 10 pesantren di daerah rawan kekeringan.',
    targetAmountIdr: 250_000_000,
    collectedAmountIdr: 148_500_000,
    progressUpdates: ['4 titik sumur bor & panel surya telah beroperasi melayani 1.400 santri.'],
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
      }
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

    return {
      aiClaimForbidden: true,
      verificationPolicy:
        'Status halal HANYA bersumber dari registri sertifikat resmi (BPJPH / MUI) dan TIDAK PERNAH diklaim secara otomatis hanya berdasarkan AI (PRD §4.3).',
      items: filtered,
    };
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
    return list.map((w) => ({
      ...w,
      progressPercent: Math.min(100, Math.round((w.collectedAmountIdr / w.targetAmountIdr) * 100)),
    }));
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
      projectTitle: resolvedTitle,
      amountIdr: dto.amountIdr,
      paymentStatus: doc.paymentStatus,
      certificateEligible: doc.certificateEligible,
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
      projectTitle: d.projectTitle,
      amountIdr: d.amountIdr,
      paymentStatus: d.paymentStatus,
      certificateEligible: d.certificateEligible,
      createdAt: (d as unknown as { createdAt?: Date }).createdAt,
    }));
  }
}
