import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  EnvironmentalAction,
  EnvironmentalActionDocument,
  GreenActionCategory,
} from './schemas/environmental-action.schema';
import { CreateGreenActionDto } from './dto/green-islam.dto';
import { sha256Hex } from '../../common/utils/crypto.util';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { SecuritySeverity } from '../security/schemas/security-event.schema';

const GREEN_CHALLENGES = [
  {
    id: 'hemat-air-wudu',
    category: GreenActionCategory.WaterSaving,
    title: 'Hemat Air Wudu (Sunah Tanpa Israf)',
    description: 'Mengurangi pemborosan air saat berwudu dan aktivitas rumah tangga (QS. Al-A’raf: 31).',
    defaultUnit: 'liter',
    ecoPoints: 20,
  },
  {
    id: 'bebas-plastik',
    category: GreenActionCategory.WasteReduction,
    title: 'Kurangi Sampah Plastik Sekali Pakai',
    description: 'Bawa tumbler dan kantong belanja kain untuk mengurangi timbulan sampah plastik.',
    defaultUnit: 'kg',
    ecoPoints: 25,
  },
  {
    id: 'hemat-listrik-masjid',
    category: GreenActionCategory.ElectricitySaving,
    title: 'Hemat Energi Listrik Harian',
    description: 'Matikan lampu, AC, dan perangkat elektronik saat tidak digunakan.',
    defaultUnit: 'kWh',
    ecoPoints: 20,
  },
  {
    id: 'sedekah-pohon',
    category: GreenActionCategory.TreePlanting,
    title: 'Penghijauan & Sedekah Pohon',
    description: 'Menanam pohon produktif atau tanaman peneduh sebagai amal jariyah ekologis.',
    defaultUnit: 'pohon',
    ecoPoints: 40,
  },
];

@Injectable()
export class GreenIslamService {
  constructor(
    @InjectModel(EnvironmentalAction.name)
    private readonly actionModel: Model<EnvironmentalActionDocument>,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
  ) {}

  getChallenges() {
    return {
      ecotheologyPrinciple:
        'QS. Al-A’raf: 31 & HR. Ahmad — Menjaga bumi (khalifah fil ardh) dan melarang israf (berlebih-lebihan), termasuk dalam penggunaan air wudu.',
      items: GREEN_CHALLENGES,
    };
  }

  async logAction(
    userId: string,
    userRole: string,
    dto: CreateGreenActionDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    // Normalize and hash evidence to detect duplicate submissions (PRD §3.10)
    const normalizedEvidence = `${dto.category}|${dto.title.trim().toLowerCase()}|${dto.evidenceNote.trim().toLowerCase()}`;
    const evidenceHash = sha256Hex(normalizedEvidence);

    const duplicate = await this.actionModel
      .findOne({ userId: new Types.ObjectId(userId), evidenceHash })
      .select({ _id: 1, recordedAtServer: 1 })
      .lean()
      .exec();

    if (duplicate) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Low,
        eventType: 'GREEN_ISLAM_DUPLICATE_EVIDENCE',
        userId,
        summary: 'Pengiriman bukti aktivitas Green Islam yang identik terdeteksi dan ditolak.',
        details: { category: dto.category, evidenceHash: evidenceHash.slice(0, 16) },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new ConflictException(
        'Bukti kegiatan yang sama sudah pernah Anda kirimkan sebelumnya. Mohon kirimkan bukti aksi baru.',
      );
    }

    const challengeMeta = GREEN_CHALLENGES.find((c) => c.category === dto.category);
    const ecoPointsAwarded = challengeMeta?.ecoPoints ?? 15;
    const serverTime = new Date();

    const saved = await this.actionModel.create({
      userId: new Types.ObjectId(userId),
      category: dto.category,
      title: dto.title.trim(),
      quantity: dto.quantity,
      unit: dto.unit.trim(),
      evidenceNote: dto.evidenceNote.trim(),
      evidenceHash,
      verificationStatus: 'verified',
      ecoPointsAwarded,
      recordedAtServer: serverTime,
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'GREEN_ISLAM_ACTION_LOGGED',
      module: 'green-islam',
      resourceType: 'EnvironmentalAction',
      resourceId: saved._id.toString(),
      after: { category: dto.category, quantity: dto.quantity, ecoPointsAwarded },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      id: saved._id.toString(),
      category: saved.category,
      title: saved.title,
      quantity: saved.quantity,
      unit: saved.unit,
      verificationStatus: saved.verificationStatus,
      ecoPointsAwarded: saved.ecoPointsAwarded,
      recordedAtServer: saved.recordedAtServer,
    };
  }

  async getUserSummary(userId: string) {
    const actions = await this.actionModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ recordedAtServer: -1 })
      .limit(30)
      .lean()
      .exec();

    const totalEcoPoints = actions.reduce((sum, a) => sum + a.ecoPointsAwarded, 0);
    const badges: string[] = [];
    if (actions.length >= 1) badges.push('Penggerak Bumi Hijau');
    if (totalEcoPoints >= 100) badges.push('Khalifah Peduli Lingkungan');

    return {
      totalActions: actions.length,
      totalEcoPoints,
      badges,
      items: actions.map((a) => ({
        id: a._id.toString(),
        category: a.category,
        title: a.title,
        quantity: a.quantity,
        unit: a.unit,
        evidenceNote: a.evidenceNote,
        verificationStatus: a.verificationStatus,
        ecoPointsAwarded: a.ecoPointsAwarded,
        recordedAtServer: a.recordedAtServer,
      })),
    };
  }
}
