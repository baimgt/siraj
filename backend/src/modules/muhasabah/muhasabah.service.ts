import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Journal, JournalDocument } from './schemas/journal.schema';
import { CreateJournalDto, UpdateJournalDto } from './dto/muhasabah.dto';
import { decryptSensitiveField, encryptSensitiveField } from '../../common/utils/crypto.util';
import { assertOwnership } from '../../common/utils/ownership.util';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class MuhasabahService {
  constructor(
    @InjectModel(Journal.name)
    private readonly journalModel: Model<JournalDocument>,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  private getKey(): string {
    return this.configService.get<string>('security.dataEncryptionKey')!;
  }

  private decryptJournal(doc: Journal & { _id: Types.ObjectId; createdAt?: Date; updatedAt?: Date }) {
    const key = this.getKey();
    return {
      id: doc._id.toString(),
      title: decryptSensitiveField(doc.titleEncrypted, key),
      content: decryptSensitiveField(doc.contentEncrypted, key),
      gratitudeNotes: doc.gratitudeEncrypted
        ? decryptSensitiveField(doc.gratitudeEncrypted, key)
        : null,
      mood: doc.mood,
      positiveHabits: doc.positiveHabits,
      selfRating: doc.selfRating,
      entryDateKey: doc.entryDateKey,
      encryptedAtRest: true,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  async create(
    userId: string,
    userRole: string,
    dto: CreateJournalDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const key = this.getKey();
    const doc = await this.journalModel.create({
      userId: new Types.ObjectId(userId),
      titleEncrypted: encryptSensitiveField(dto.title.trim(), key),
      contentEncrypted: encryptSensitiveField(dto.content.trim(), key),
      gratitudeEncrypted: dto.gratitudeNotes?.trim()
        ? encryptSensitiveField(dto.gratitudeNotes.trim(), key)
        : null,
      mood: dto.mood,
      positiveHabits: dto.positiveHabits || [],
      selfRating: dto.selfRating ?? 4,
      entryDateKey: new Date().toISOString().slice(0, 10),
    });

    // Audit metadata only — NEVER log plaintext private journal content!
    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MUHASABAH_JOURNAL_CREATED',
      module: 'smart-muhasabah',
      resourceType: 'Journal',
      resourceId: doc._id.toString(),
      after: { encryptedAtRest: true, mood: doc.mood },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return this.decryptJournal(doc);
  }

  async listForOwner(userId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const filter = { userId: new Types.ObjectId(userId), deletedAt: null };

    const [docs, total] = await Promise.all([
      this.journalModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec(),
      this.journalModel.countDocuments(filter).exec(),
    ]);

    const items = docs.map((d) => this.decryptJournal(d));
    const avgRating =
      items.length > 0
        ? Number((items.reduce((a, b) => a + b.selfRating, 0) / items.length).toFixed(1))
        : 0;

    return {
      privacyNotice: 'Seluruh isi jurnal terenkripsi AES-256-GCM dan hanya dapat dibaca oleh Anda.',
      stats: { totalEntries: total, averageSelfRating: avgRating },
      items,
      pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
    };
  }

  async updateForOwner(
    userId: string,
    userRole: string,
    journalId: string,
    dto: UpdateJournalDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(journalId)) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    const doc = await this.journalModel.findOne({ _id: journalId, deletedAt: null }).exec();
    if (!doc) throw new NotFoundException('Jurnal tidak ditemukan.');
    assertOwnership(doc.userId, userId, 'jurnal muhasabah');

    const key = this.getKey();
    if (dto.title !== undefined) doc.titleEncrypted = encryptSensitiveField(dto.title.trim(), key);
    if (dto.content !== undefined)
      doc.contentEncrypted = encryptSensitiveField(dto.content.trim(), key);
    if (dto.gratitudeNotes !== undefined) {
      doc.gratitudeEncrypted = dto.gratitudeNotes?.trim()
        ? encryptSensitiveField(dto.gratitudeNotes.trim(), key)
        : null;
    }
    if (dto.mood !== undefined) doc.mood = dto.mood;
    if (dto.positiveHabits !== undefined) doc.positiveHabits = dto.positiveHabits;
    if (dto.selfRating !== undefined) doc.selfRating = dto.selfRating;
    await doc.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MUHASABAH_JOURNAL_UPDATED',
      module: 'smart-muhasabah',
      resourceType: 'Journal',
      resourceId: doc._id.toString(),
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return this.decryptJournal(doc);
  }

  async deleteForOwner(
    userId: string,
    userRole: string,
    journalId: string,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    if (!Types.ObjectId.isValid(journalId)) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    const doc = await this.journalModel.findOne({ _id: journalId, deletedAt: null }).exec();
    if (!doc) throw new NotFoundException('Jurnal tidak ditemukan.');
    assertOwnership(doc.userId, userId, 'jurnal muhasabah');

    doc.deletedAt = new Date();
    await doc.save();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MUHASABAH_JOURNAL_DELETED',
      module: 'smart-muhasabah',
      resourceType: 'Journal',
      resourceId: doc._id.toString(),
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return { id: doc._id.toString(), deletedAt: doc.deletedAt };
  }
}
