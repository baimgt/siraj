import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ZakatCalculation,
  ZakatCalculationDocument,
  ZakatType,
} from './schemas/zakat-calculation.schema';
import { CalculateZakatDto } from './dto/zakat.dto';
import { AuditService } from '../audit/audit.service';

export interface ZakatReferenceConfig {
  algorithmVersion: string;
  referenceVersion: string;
  referenceSource: string;
  effectiveDate: string;
  goldPricePerGramIdr: number;
  silverPricePerGramIdr: number;
  goldNisabGrams: number;
  silverNisabGrams: number;
  goldNisabIdr: number;
  silverNisabIdr: number;
  monthlyIncomeNisabIdr: number;
  agricultureNisabKg: number;
  ricePricePerKgIdr: number;
  fitrahRiceKgPerPerson: number;
  fitrahAmountPerPersonIdr: number;
  distributionInstitutions: Array<{ name: string; type: string; website: string }>;
}

/**
 * Server-Authoritative Zakat Calculation Engine (PRD §3.1 & §8.5)
 * Client supplies inputs only; nisab, rates, and final zakat amount are computed strictly server-side.
 */
@Injectable()
export class ZakatService {
  constructor(
    @InjectModel(ZakatCalculation.name)
    private readonly zakatModel: Model<ZakatCalculationDocument>,
    private readonly auditService: AuditService,
  ) {}

  getReferences(): ZakatReferenceConfig {
    const goldPricePerGramIdr = 1_550_000;
    const silverPricePerGramIdr = 18_000;
    const goldNisabGrams = 85;
    const silverNisabGrams = 595;
    const goldNisabIdr = goldPricePerGramIdr * goldNisabGrams; // Rp 131.750.000
    const silverNisabIdr = silverPricePerGramIdr * silverNisabGrams; // Rp 10.710.000
    const ricePricePerKgIdr = 16_000;
    const fitrahRiceKgPerPerson = 2.5;

    return {
      algorithmVersion: 'siraj-zakat-v1.0.0',
      referenceVersion: 'baznas-2026.1',
      referenceSource: 'SK BAZNAS RI & Pedoman Fikih Zakat Kemenag RI',
      effectiveDate: '2026-01-01T00:00:00.000Z',
      goldPricePerGramIdr,
      silverPricePerGramIdr,
      goldNisabGrams,
      silverNisabGrams,
      goldNisabIdr,
      silverNisabIdr,
      monthlyIncomeNisabIdr: Math.round(goldNisabIdr / 12),
      agricultureNisabKg: 653,
      ricePricePerKgIdr,
      fitrahRiceKgPerPerson,
      fitrahAmountPerPersonIdr: Math.round(ricePricePerKgIdr * fitrahRiceKgPerPerson),
      distributionInstitutions: [
        { name: 'BAZNAS RI (Badan Amil Zakat Nasional)', type: 'Resmi Pemerintah', website: 'https://baznas.go.id' },
        { name: 'LAZISMU', type: 'LAZ Nasional Terverifikasi', website: 'https://lazismu.org' },
        { name: 'NU Care - LAZISNU', type: 'LAZ Nasional Terverifikasi', website: 'https://nucare.id' },
        { name: 'Dompet Dhuafa', type: 'LAZ Nasional Terverifikasi', website: 'https://dompetdhuafa.org' },
      ],
    };
  }

  computeZakat(dto: CalculateZakatDto) {
    const ref = this.getReferences();
    let isObligatory = false;
    let zakatAmountIdr = 0;
    let nisabThresholdIdr = ref.goldNisabIdr;
    let rateDescription = '2,5%';
    let explanation = '';
    let netBaseIdr = 0;

    switch (dto.zakatType) {
      case ZakatType.Maal:
      case ZakatType.Perdagangan: {
        const assets = dto.totalAssetsIdr ?? 0;
        const debt = dto.shortTermDebtIdr ?? 0;
        const haul = dto.haulReached ?? true;
        netBaseIdr = Math.max(0, assets - debt);
        nisabThresholdIdr = ref.goldNisabIdr;
        isObligatory = haul && netBaseIdr >= nisabThresholdIdr;
        zakatAmountIdr = isObligatory ? Math.round(netBaseIdr * 0.025) : 0;
        explanation = !haul
          ? 'Harta belum mencapai haul (1 tahun kepemilikan), sehingga belum wajib zakat.'
          : isObligatory
            ? `Harta bersih Rp ${netBaseIdr.toLocaleString('id-ID')} mencapai nisab 85g emas (Rp ${nisabThresholdIdr.toLocaleString('id-ID')}). Wajib zakat 2,5%.`
            : `Harta bersih Rp ${netBaseIdr.toLocaleString('id-ID')} di bawah nisab 85g emas (Rp ${nisabThresholdIdr.toLocaleString('id-ID')}). Dianjurkan infak/sedekah.`;
        break;
      }

      case ZakatType.Penghasilan: {
        const income = (dto.monthlyIncomeIdr ?? 0) + (dto.monthlyBonusIdr ?? 0);
        const essential = dto.monthlyEssentialExpenseIdr ?? 0;
        netBaseIdr = Math.max(0, income - essential);
        nisabThresholdIdr = ref.monthlyIncomeNisabIdr;
        isObligatory = netBaseIdr >= nisabThresholdIdr;
        zakatAmountIdr = isObligatory ? Math.round(netBaseIdr * 0.025) : 0;
        explanation = isObligatory
          ? `Penghasilan bersih bulanan Rp ${netBaseIdr.toLocaleString('id-ID')} mencapai nisab bulanan setara 1/12 dari 85g emas (Rp ${nisabThresholdIdr.toLocaleString('id-ID')}). Wajib zakat 2,5%.`
          : `Penghasilan bersih bulanan Rp ${netBaseIdr.toLocaleString('id-ID')} di bawah nisab bulanan (Rp ${nisabThresholdIdr.toLocaleString('id-ID')}).`;
        break;
      }

      case ZakatType.EmasPerak: {
        const goldGrams = dto.goldGrams ?? 0;
        const silverGrams = dto.silverGrams ?? 0;
        const haul = dto.haulReached ?? true;
        const goldVal = Math.round(goldGrams * ref.goldPricePerGramIdr);
        const silverVal = Math.round(silverGrams * ref.silverPricePerGramIdr);
        const goldWajib = haul && goldGrams >= ref.goldNisabGrams;
        const silverWajib = haul && silverGrams >= ref.silverNisabGrams;
        isObligatory = goldWajib || silverWajib;
        netBaseIdr = (goldWajib ? goldVal : 0) + (silverWajib ? silverVal : 0);
        zakatAmountIdr = Math.round(netBaseIdr * 0.025);
        nisabThresholdIdr = goldGrams > 0 ? ref.goldNisabIdr : ref.silverNisabIdr;
        explanation = !haul
          ? 'Kepemilikan emas/perak belum mencapai haul 1 tahun.'
          : isObligatory
            ? `Kepemilikan mencapai nisab (${goldWajib ? `${goldGrams}g emas` : ''}${goldWajib && silverWajib ? ' & ' : ''}${silverWajib ? `${silverGrams}g perak` : ''}). Wajib zakat 2,5%.`
            : `Belum mencapai nisab 85g emas atau 595g perak.`;
        break;
      }

      case ZakatType.Pertanian: {
        const harvestKg = dto.harvestKg ?? 0;
        const price = dto.cropPricePerKgIdr ?? ref.ricePricePerKgIdr;
        const isPaid = dto.irrigationType === 'paid_irrigation';
        const rate = isPaid ? 0.05 : 0.1;
        rateDescription = isPaid ? '5% (Irigasi Berbiaya)' : '10% (Tadah Hujan / Alami)';
        nisabThresholdIdr = Math.round(ref.agricultureNisabKg * price);
        netBaseIdr = Math.round(harvestKg * price);
        isObligatory = harvestKg >= ref.agricultureNisabKg;
        zakatAmountIdr = isObligatory ? Math.round(netBaseIdr * rate) : 0;
        explanation = isObligatory
          ? `Hasil panen ${harvestKg} kg mencapai nisab 653 kg (5 wasaq). Tarif zakat ${rateDescription}, ditunaikan saat panen tanpa syarat haul.`
          : `Hasil panen ${harvestKg} kg di bawah nisab 653 kg (5 wasaq).`;
        break;
      }

      case ZakatType.Fitrah: {
        const people = dto.peopleCount ?? 1;
        rateDescription = `${ref.fitrahRiceKgPerPerson} kg beras / jiwa`;
        nisabThresholdIdr = 0;
        netBaseIdr = people * ref.fitrahAmountPerPersonIdr;
        isObligatory = people >= 1;
        zakatAmountIdr = netBaseIdr;
        explanation = `Zakat fitrah untuk ${people} jiwa setara ${(people * ref.fitrahRiceKgPerPerson).toFixed(1)} kg beras (Rp ${ref.fitrahAmountPerPersonIdr.toLocaleString('id-ID')}/jiwa).`;
        break;
      }

      default:
        throw new BadRequestException('Jenis zakat tidak didukung.');
    }

    return {
      zakatType: dto.zakatType,
      isObligatory,
      netBaseIdr,
      nisabThresholdIdr,
      zakatAmountIdr,
      rateDescription,
      explanation,
      algorithmVersion: ref.algorithmVersion,
      referenceVersion: ref.referenceVersion,
      referenceSource: ref.referenceSource,
      referenceEffectiveDate: ref.effectiveDate,
      calculatedAt: new Date().toISOString(),
    };
  }

  async calculateAndPersist(
    dto: CalculateZakatDto,
    actor?: { userId: string; role: string; correlationId?: string; ip?: string; ua?: string },
  ) {
    const result = this.computeZakat(dto);

    if (actor?.userId) {
      const saved = await this.zakatModel.create({
        userId: new Types.ObjectId(actor.userId),
        zakatType: dto.zakatType,
        inputSnapshot: dto as unknown as Record<string, unknown>,
        isObligatory: result.isObligatory,
        zakatAmountIdr: result.zakatAmountIdr,
        nisabThresholdIdr: result.nisabThresholdIdr,
        rateDescription: result.rateDescription,
        explanation: result.explanation,
        algorithmVersion: result.algorithmVersion,
        referenceVersion: result.referenceVersion,
        referenceSource: result.referenceSource,
        referenceEffectiveDate: new Date(result.referenceEffectiveDate),
      });

      await this.auditService.record({
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'ZAKAT_CALCULATED',
        module: 'smart-zakat',
        resourceType: 'ZakatCalculation',
        resourceId: saved._id.toString(),
        after: {
          zakatType: dto.zakatType,
          zakatAmountIdr: result.zakatAmountIdr,
          algorithmVersion: result.algorithmVersion,
        },
        status: 'success',
        correlationId: actor.correlationId,
        sourceIp: actor.ip,
        userAgent: actor.ua,
      });

      return { id: saved._id.toString(), savedToHistory: true, ...result };
    }

    return { id: null, savedToHistory: false, ...result };
  }

  async getHistory(userId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const filter = { userId: new Types.ObjectId(userId) };

    const [items, total] = await Promise.all([
      this.zakatModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec(),
      this.zakatModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map((item) => ({
        id: item._id.toString(),
        zakatType: item.zakatType,
        isObligatory: item.isObligatory,
        zakatAmountIdr: item.zakatAmountIdr,
        nisabThresholdIdr: item.nisabThresholdIdr,
        rateDescription: item.rateDescription,
        explanation: item.explanation,
        algorithmVersion: item.algorithmVersion,
        referenceVersion: item.referenceVersion,
        createdAt: (item as unknown as { createdAt?: Date }).createdAt,
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }
}
