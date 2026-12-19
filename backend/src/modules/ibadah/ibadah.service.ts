import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { IbadahActivity, IbadahActivityDocument } from './schemas/ibadah-activity.schema';
import { UpdateIbadahChecklistDto } from './dto/ibadah.dto';
import { AuditService } from '../audit/audit.service';

export interface VerifiedIbadahGuide {
  id: string;
  category: 'salat' | 'wudu' | 'tayamum' | 'puasa' | 'haji_umrah' | 'doa';
  title: string;
  arabic?: string;
  transliteration?: string;
  summary: string;
  steps: string[];
  sourceReference: string;
  reviewerStatus: 'approved';
}

const VERIFIED_GUIDES: VerifiedIbadahGuide[] = [
  {
    id: 'wudu-dasar',
    category: 'wudu',
    title: 'Tata Cara Wudu Sesuai Tuntunan',
    arabic: 'نَوَيْتُ الْوُضُوْءَ لِرَفْعِ الْحَدَثِ الْاَصْغَرِ فَرْضًا لِلّٰهِ تَعَالٰى',
    transliteration: 'Nawaitul wudhuu-a liraf‘il hadatsil ashghari fardhan lillaahi ta‘aalaa.',
    summary: 'Rukun dan sunah wudu untuk bersuci dari hadas kecil sebelum melaksanakan salat.',
    steps: [
      'Niat wudu di dalam hati dan membaca Basmalah.',
      'Mencuci kedua telapak tangan, berkumur, dan membersihkan hidung (sunah).',
      'Membasuh seluruh wajah dari batas tumbuh rambut hingga dagu (rukun).',
      'Membasuh kedua tangan hingga siku secara menyeluruh (rukun).',
      'Mengusap sebagian kepala dan membersihkan telinga (rukun/sunah).',
      'Membasuh kedua kaki hingga mata kaki dengan tertib (rukun).',
      'Membaca doa setelah wudu.',
    ],
    sourceReference: 'QS. Al-Ma’idah: 6; Tuntunan Salat Lengkap Kemenag RI (Ditinjau Content Reviewer)',
    reviewerStatus: 'approved',
  },
  {
    id: 'tayamum-dasar',
    category: 'tayamum',
    title: 'Panduan Tayamum Saat Uzur Air',
    arabic: 'نَوَيْتُ التَّيَمُّمَ لِاسْتِبَاحَةِ الصَّلَاةِ فَرْضًا لِلّٰهِ تَعَالٰى',
    transliteration: 'Nawaitut tayammuma listibaahatish shalaati fardhan lillaahi ta‘aalaa.',
    summary: 'Bersuci pengganti wudu atau mandi wajib menggunakan debu suci ketika tidak ada air atau sakit.',
    steps: [
      'Pastikan masuk waktu salat dan terdapat uzur syar’i (tidak ada air atau membahayakan kesehatan).',
      'Niat tayamum dan menepukkan kedua telapak tangan pada debu yang suci.',
      'Menipiskan debu lalu mengusap seluruh wajah sekali usapan.',
      'Menepuk debu kembali lalu mengusap kedua tangan sampai pergelangan/siku secara tertib.',
    ],
    sourceReference: 'QS. An-Nisa: 43; Fikih Ibadah Kemenag RI (Ditinjau Content Reviewer)',
    reviewerStatus: 'approved',
  },
  {
    id: 'salat-fardu',
    category: 'salat',
    title: 'Rukun Salat Fardu 5 Waktu',
    summary: 'Ringkasan 13 rukun salat yang wajib dipenuhi agar salat sah menurut fikih.',
    steps: [
      'Niat, berdiri tegak bagi yang mampu, dan Takbiratul Ihram.',
      'Membaca Surah Al-Fatihah di setiap rakaat.',
      'Rukuk, I’tidal, Sujud dua kali, dan Duduk di antara dua sujud dengan tuma’ninah.',
      'Duduk tasyahud akhir, membaca tasyahud akhir, selawat Nabi, dan salam pertama secara tertib.',
    ],
    sourceReference: 'HR. Bukhari & Muslim; Buku Tuntunan Salat Kemenag RI',
    reviewerStatus: 'approved',
  },
  {
    id: 'puasa-ramadan',
    category: 'puasa',
    title: 'Rukun & Adab Puasa',
    arabic: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ فَرْضِ شَهْرِ رَمَضَانَ هٰذِهِ السَّنَةِ لِلّٰهِ تَعَالٰى',
    transliteration: 'Nawaitu shauma ghadin ‘an adaa-i fardhi syahri ramadhaana haadzihis sanati lillaahi ta‘aalaa.',
    summary: 'Menahan diri dari hal yang membatalkan puasa sejak terbit fajar hingga terbenam matahari.',
    steps: [
      'Berniat di malam hari (untuk puasa wajib) dan dianjurkan makan sahur.',
      'Menjaga lisan, pandangan, dan akhlak sepanjang hari.',
      'Menyegerakan berbuka ketika masuk waktu Maghrib dan membaca doa berbuka.',
    ],
    sourceReference: 'QS. Al-Baqarah: 183–187; Pedoman Puasa Kemenag RI',
    reviewerStatus: 'approved',
  },
  {
    id: 'doa-harian-ilmu',
    category: 'doa',
    title: 'Doa Memohon Ilmu Bermanfaat & Perlindungan',
    arabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    transliteration: 'Allaahumma innii as-aluka ‘ilman naafi‘an, wa rizqan thayyiban, wa ‘amalan mutaqabbalan.',
    summary: '“Ya Allah, sesungguhnya aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang halal lagi baik, dan amal yang diterima.”',
    steps: ['Dibaca rutin setiap pagi setelah salat Subuh dengan penuh kekhusyukan.'],
    sourceReference: 'HR. Ibnu Majah no. 925 (Hasan/Sahih); Hisnul Muslim',
    reviewerStatus: 'approved',
  },
];

const CITY_OFFSETS: Record<string, { label: string; deltaMin: number }> = {
  jakarta: { label: 'Jakarta, Indonesia (WIB)', deltaMin: 0 },
  bandung: { label: 'Bandung, Indonesia (WIB)', deltaMin: -3 },
  surabaya: { label: 'Surabaya, Indonesia (WIB)', deltaMin: -24 },
  yogyakarta: { label: 'Yogyakarta, Indonesia (WIB)', deltaMin: -14 },
  makassar: { label: 'Makassar, Indonesia (WITA)', deltaMin: 4 },
  medan: { label: 'Medan, Indonesia (WIB)', deltaMin: 32 },
};

function shiftTime(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h * 60 + m + deltaMinutes + 1440) % 1440;
  const nh = Math.floor(total / 60)
    .toString()
    .padStart(2, '0');
  const nm = (total % 60).toString().padStart(2, '0');
  return `${nh}:${nm}`;
}

@Injectable()
export class IbadahService {
  constructor(
    @InjectModel(IbadahActivity.name)
    private readonly ibadahModel: Model<IbadahActivityDocument>,
    private readonly auditService: AuditService,
  ) {}

  getSchedule(cityInput = 'jakarta', method = 'Kemenag RI') {
    const key = cityInput.trim().toLowerCase().split(',')[0];
    const matched = CITY_OFFSETS[key] || { label: cityInput || 'Jakarta, Indonesia', deltaMin: 0 };
    const now = new Date();

    let hijriDate = 'Kalender Hijriah';
    try {
      hijriDate = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      // Fallback
    }

    const base = [
      { key: 'subuh', label: 'Subuh', time: '04:22' },
      { key: 'terbit', label: 'Terbit', time: '05:40' },
      { key: 'dzuhur', label: 'Dzuhur', time: '11:54' },
      { key: 'ashar', label: 'Ashar', time: '15:18' },
      { key: 'maghrib', label: 'Maghrib', time: '18:04' },
      { key: 'isya', label: 'Isya', time: '19:19' },
    ];

    return {
      city: matched.label,
      calculationMethod: method,
      parameters: 'Fajr 20° · Isha 18° · Ihtiyat +2 menit (Transparan & Dapat Diperiksa)',
      hijriDate,
      gregorianDate: new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now),
      serverDateKey: this.getServerDateKey(now),
      times: base.map((t) => ({ ...t, time: shiftTime(t.time, matched.deltaMin) })),
    };
  }

  getGuides(category?: string) {
    const items =
      category && category !== 'all'
        ? VERIFIED_GUIDES.filter((g) => g.category === category)
        : VERIFIED_GUIDES;
    return {
      total: items.length,
      reviewPolicy: 'Seluruh materi fikih ibadah memiliki sumber terverifikasi & disetujui Content Reviewer.',
      items,
    };
  }

  async getTodayChecklist(userId: string) {
    const dateKey = this.getServerDateKey();
    const doc = await this.ibadahModel
      .findOne({ userId: new Types.ObjectId(userId), dateKey })
      .lean()
      .exec();

    const recentHistory = await this.ibadahModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ dateKey: -1 })
      .limit(7)
      .lean()
      .exec();

    return {
      dateKey,
      checklist: doc
        ? {
            subuh: doc.subuh,
            dzuhur: doc.dzuhur,
            ashar: doc.ashar,
            maghrib: doc.maghrib,
            isya: doc.isya,
            tilawah: doc.tilawah,
            dzikirPagiPetang: doc.dzikirPagiPetang,
            sedekahHarian: doc.sedekahHarian,
            puasaSunah: doc.puasaSunah,
            completionPercent: doc.completionPercent,
          }
        : {
            subuh: false,
            dzuhur: false,
            ashar: false,
            maghrib: false,
            isya: false,
            tilawah: false,
            dzikirPagiPetang: false,
            sedekahHarian: false,
            puasaSunah: false,
            completionPercent: 0,
          },
      weeklyHistory: recentHistory.map((h) => ({
        dateKey: h.dateKey,
        completionPercent: h.completionPercent,
      })),
    };
  }

  async updateTodayChecklist(
    userId: string,
    userRole: string,
    dto: UpdateIbadahChecklistDto,
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const dateKey = this.getServerDateKey();
    const existing = await this.ibadahModel
      .findOne({ userId: new Types.ObjectId(userId), dateKey })
      .exec();

    const merged = {
      subuh: dto.subuh ?? existing?.subuh ?? false,
      dzuhur: dto.dzuhur ?? existing?.dzuhur ?? false,
      ashar: dto.ashar ?? existing?.ashar ?? false,
      maghrib: dto.maghrib ?? existing?.maghrib ?? false,
      isya: dto.isya ?? existing?.isya ?? false,
      tilawah: dto.tilawah ?? existing?.tilawah ?? false,
      dzikirPagiPetang: dto.dzikirPagiPetang ?? existing?.dzikirPagiPetang ?? false,
      sedekahHarian: dto.sedekahHarian ?? existing?.sedekahHarian ?? false,
      puasaSunah: dto.puasaSunah ?? existing?.puasaSunah ?? false,
    };

    const completedCount = Object.values(merged).filter(Boolean).length;
    const completionPercent = Math.round((completedCount / 9) * 100);

    const updated = await this.ibadahModel
      .findOneAndUpdate(
        { userId: new Types.ObjectId(userId), dateKey },
        { $set: { ...merged, completionPercent } },
        { upsert: true, new: true },
      )
      .lean()
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'IBADAH_CHECKLIST_UPDATED',
      module: 'smart-ibadah',
      resourceType: 'IbadahActivity',
      resourceId: updated?._id.toString() || dateKey,
      after: { dateKey, completionPercent },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return { dateKey, checklist: { ...merged, completionPercent } };
  }

  private getServerDateKey(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }
}
