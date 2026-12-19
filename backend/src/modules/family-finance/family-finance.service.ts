import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  FamilyReminder,
  FamilyReminderDocument,
  FinanceGoal,
  FinanceGoalDocument,
} from './schemas/family-finance.schema';
import { CreateFamilyReminderDto, SimulateFinanceGoalDto } from './dto/family-finance.dto';
import { assertOwnership } from '../../common/utils/ownership.util';
import { AuditService } from '../audit/audit.service';

const SYARIAH_AKAD_EDUCATION = [
  {
    name: 'Murabahah (Jual Beli Transparan)',
    principle: 'Penjual menyampaikan harga perolehan dan margin keuntungan yang disepakati bersama sejak awal tanpa bunga berbunga.',
    useCase: 'Pembiayaan rumah, kendaraan, atau modal barang usaha.',
  },
  {
    name: 'Mudharabah (Bagi Hasil Modal & Keahlian)',
    principle: 'Shahibul maal menyediakan 100% modal, mudharib mengelola usaha; keuntungan dibagi sesuai nisbah, kerugian finansial murni ditanggung pemodal selama tidak ada kelalaian.',
    useCase: 'Tabungan/deposito syariah dan investasi produktif UMKM.',
  },
  {
    name: 'Musyarakah (Kemitraan Modal Bersama)',
    principle: 'Dua pihak atau lebih menyertakan modal dan berbagi keuntungan sesuai kesepakatan serta kerugian sesuai porsi modal.',
    useCase: 'Kemitraan bisnis syariah dan pembiayaan proyek bersama.',
  },
  {
    name: 'Wadiah (Titipan Amanah)',
    principle: 'Harta dititipkan untuk dijaga keselamatannya tanpa janji imbal hasil tetap di muka (bebas riba).',
    useCase: 'Rekening tabungan transaksi harian syariah.',
  },
];

const FAMILY_GUIDES = [
  {
    id: 'parenting-luqman',
    title: 'Pendidikan Anak Berbasis Nasihat Luqman (QS. Luqman: 13–19)',
    summary: 'Menanamkan tauhid, birrul walidain, kejujuran, salat, kesabaran, dan kerendahan hati tanpa kekerasan.',
    tips: [
      'Ajak anak berdialog hangat dengan panggilan penuh kasih sayang.',
      'Beri keteladanan langsung dalam kejujuran, salat berjamaah, dan sopan santun.',
      'Batasi waktu gawai secara musyawarah dengan contoh nyata dari orang tua.',
    ],
  },
  {
    id: 'komunikasi-sakinah',
    title: 'Panduan Komunikasi Keluarga Sakinah, Mawaddah, Rahmah',
    summary: 'Membangun musyawarah rumah tangga, pembagian tanggung jawab adil, dan penyelesaian konflik secara santun.',
    tips: [
      'Gunakan qaulan layyina (perkataan lembut) saat menyampaikan koreksi.',
      'Jadwalkan evaluasi pekanan keluarga termasuk anggaran belanja halal dan agenda ibadah bersama.',
    ],
  },
];

@Injectable()
export class FamilyFinanceService {
  constructor(
    @InjectModel(FinanceGoal.name) private readonly goalModel: Model<FinanceGoalDocument>,
    @InjectModel(FamilyReminder.name) private readonly reminderModel: Model<FamilyReminderDocument>,
    private readonly auditService: AuditService,
  ) {}

  // === Smart Muslim Finance ===
  getFinanceEducation() {
    return {
      principles: [
        'Bebas Riba (bunga), Gharar (ketidakjelasan), dan Maysir (spekulasi/judi).',
        'Prioritaskan kebutuhan pokok, dana darurat halal (6–12x pengeluaran bulanan), pelunasan utang, lalu zakat/infak dan investasi syariah (SBSN/Sukuk, Reksa Dana Syariah, Saham DES OJK).',
      ],
      akads: SYARIAH_AKAD_EDUCATION,
    };
  }

  simulateGoal(dto: SimulateFinanceGoalDto) {
    const saved = dto.savedAmountIdr ?? 0;
    const shortfall = Math.max(0, dto.targetAmountIdr - saved);
    const recommendedMonthlyIdr = Math.ceil(shortfall / dto.targetMonths);
    const emergencyFundTargetIdr = dto.monthlyHouseholdExpenseIdr
      ? dto.monthlyHouseholdExpenseIdr * 6
      : null;

    return {
      title: dto.title?.trim() || 'Target Tabungan Halal',
      targetAmountIdr: dto.targetAmountIdr,
      savedAmountIdr: saved,
      shortfallIdr: shortfall,
      targetMonths: dto.targetMonths,
      recommendedMonthlyIdr,
      emergencyFundMin6xIdr: emergencyFundTargetIdr,
      syariahNote:
        'Simulasi ini menggunakan skema tabungan bebas riba (0% bunga tetap). Alokasikan secara disiplin melalui rekening wadiah/mudharabah atau instrumen syariah terdaftar OJK.',
    };
  }

  async createGoal(userId: string, userRole: string, dto: SimulateFinanceGoalDto) {
    const sim = this.simulateGoal(dto);
    const saved = await this.goalModel.create({
      userId: new Types.ObjectId(userId),
      title: sim.title,
      targetAmountIdr: sim.targetAmountIdr,
      savedAmountIdr: sim.savedAmountIdr,
      targetMonths: sim.targetMonths,
      recommendedMonthlyIdr: sim.recommendedMonthlyIdr,
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MUSLIM_FINANCE_GOAL_CREATED',
      module: 'smart-muslim-finance',
      resourceType: 'FinanceGoal',
      resourceId: saved._id.toString(),
      status: 'success',
    });

    return { id: saved._id.toString(), ...sim };
  }

  async listGoals(userId: string) {
    const docs = await this.goalModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((g) => ({
      id: g._id.toString(),
      title: g.title,
      targetAmountIdr: g.targetAmountIdr,
      savedAmountIdr: g.savedAmountIdr,
      targetMonths: g.targetMonths,
      recommendedMonthlyIdr: g.recommendedMonthlyIdr,
      progressPercent: Math.min(100, Math.round((g.savedAmountIdr / g.targetAmountIdr) * 100)),
    }));
  }

  // === Smart Family ===
  getFamilyGuides() {
    return FAMILY_GUIDES;
  }

  async listReminders(userId: string) {
    const docs = await this.reminderModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((r) => ({
      id: r._id.toString(),
      title: r.title,
      category: r.category,
      assignedTo: r.assignedTo,
      scheduleLabel: r.scheduleLabel,
      completed: r.completed,
    }));
  }

  async createReminder(userId: string, userRole: string, dto: CreateFamilyReminderDto) {
    const saved = await this.reminderModel.create({
      userId: new Types.ObjectId(userId),
      title: dto.title.trim(),
      category: dto.category,
      assignedTo: dto.assignedTo.trim(),
      scheduleLabel: dto.scheduleLabel.trim(),
      completed: false,
    });

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'FAMILY_REMINDER_CREATED',
      module: 'smart-family',
      resourceType: 'FamilyReminder',
      resourceId: saved._id.toString(),
      status: 'success',
    });

    return {
      id: saved._id.toString(),
      title: saved.title,
      category: saved.category,
      assignedTo: saved.assignedTo,
      scheduleLabel: saved.scheduleLabel,
      completed: saved.completed,
    };
  }

  async toggleReminder(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Agenda keluarga tidak ditemukan.');
    const doc = await this.reminderModel.findById(id).exec();
    if (!doc) throw new NotFoundException('Agenda keluarga tidak ditemukan.');
    assertOwnership(doc.userId, userId, 'agenda keluarga');
    doc.completed = !doc.completed;
    await doc.save();
    return { id: doc._id.toString(), completed: doc.completed };
  }

  async deleteReminder(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Agenda keluarga tidak ditemukan.');
    const doc = await this.reminderModel.findById(id).exec();
    if (!doc) throw new NotFoundException('Agenda keluarga tidak ditemukan.');
    assertOwnership(doc.userId, userId, 'agenda keluarga');
    await doc.deleteOne();
    return { id };
  }
}
