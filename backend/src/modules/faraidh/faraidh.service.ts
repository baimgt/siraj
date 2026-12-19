import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FaraidhCase, FaraidhCaseDocument } from './schemas/faraidh-case.schema';
import { CalculateFaraidhDto } from './dto/faraidh.dto';
import { computeFaraidh } from './faraidh.engine';
import { AuditService } from '../audit/audit.service';
import { assertOwnership } from '../../common/utils/ownership.util';

@Injectable()
export class FaraidhService {
  constructor(
    @InjectModel(FaraidhCase.name)
    private readonly faraidhModel: Model<FaraidhCaseDocument>,
    private readonly auditService: AuditService,
  ) {}

  async calculateAndSave(
    userId: string,
    userRole: string,
    dto: CalculateFaraidhDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const result = computeFaraidh(dto);
    const label = dto.caseLabel?.trim() || `Kasus Waris (${new Date().toLocaleDateString('id-ID')})`;

    const saved = await this.faraidhModel.create({
      userId: new Types.ObjectId(userId),
      caseLabel: label,
      inputSnapshot: dto as unknown as Record<string, unknown>,
      resultSnapshot: result as unknown as Record<string, unknown>,
      awlApplied: result.awlApplied,
      raddApplied: result.raddApplied,
      requiresScholarReview: result.requiresScholarReview,
      algorithmVersion: result.algorithmVersion,
      referenceSource: result.referenceSource,
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'FARAIDH_CALCULATED',
      module: 'smart-faraidh',
      resourceType: 'FaraidhCase',
      resourceId: saved._id.toString(),
      after: {
        estateAmountIdr: dto.estateAmountIdr,
        awlApplied: result.awlApplied,
        raddApplied: result.raddApplied,
        algorithmVersion: result.algorithmVersion,
      },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      id: saved._id.toString(),
      caseLabel: saved.caseLabel,
      createdAt: (saved as unknown as { createdAt?: Date }).createdAt,
      ...result,
    };
  }

  async getHistory(userId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const filter = { userId: new Types.ObjectId(userId) };

    const [items, total] = await Promise.all([
      this.faraidhModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec(),
      this.faraidhModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map((c) => ({
        id: c._id.toString(),
        caseLabel: c.caseLabel,
        awlApplied: c.awlApplied,
        raddApplied: c.raddApplied,
        requiresScholarReview: c.requiresScholarReview,
        algorithmVersion: c.algorithmVersion,
        estateAmountIdr: (c.resultSnapshot as { estateAmountIdr?: number })?.estateAmountIdr ?? 0,
        createdAt: (c as unknown as { createdAt?: Date }).createdAt,
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getCaseById(userId: string, caseId: string) {
    if (!Types.ObjectId.isValid(caseId)) {
      throw new NotFoundException('Kasus faraidh tidak ditemukan.');
    }
    const doc = await this.faraidhModel.findById(caseId).lean().exec();
    if (!doc) {
      throw new NotFoundException('Kasus faraidh tidak ditemukan.');
    }
    assertOwnership(doc.userId, userId, 'kasus faraidh');
    return {
      id: doc._id.toString(),
      caseLabel: doc.caseLabel,
      inputSnapshot: doc.inputSnapshot,
      resultSnapshot: doc.resultSnapshot,
      algorithmVersion: doc.algorithmVersion,
      referenceSource: doc.referenceSource,
      createdAt: (doc as unknown as { createdAt?: Date }).createdAt,
    };
  }
}
