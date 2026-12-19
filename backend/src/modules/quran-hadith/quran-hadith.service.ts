import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  HadithBookmark,
  HadithBookmarkDocument,
  QuranBookmark,
  QuranBookmarkDocument,
} from './schemas/quran-hadith.schema';
import { CalculateKhatamTargetDto, CreateQuranBookmarkDto } from './dto/quran-hadith.dto';
import { assertOwnership } from '../../common/utils/ownership.util';
import { AuditService } from '../audit/audit.service';
import { ALL_114_SURAH_META } from './quran-surahs-114.data';

export interface VerifiedSurah {
  number: number;
  name: string;
  arabicName: string;
  meaning: string;
  revelation: 'Makkiyah' | 'Madaniyah';
  juz: number;
  ayahCount: number;
  sourceReference: string;
  ayahs: Array<{ number: number; arabic: string; transliteration: string; translationId: string }>;
}

const VERIFIED_SURAHS: VerifiedSurah[] = [
  {
    number: 1,
    name: 'Al-Fatihah',
    arabicName: 'الفاتحة',
    meaning: 'Pembukaan',
    revelation: 'Makkiyah',
    juz: 1,
    ayahCount: 7,
    sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    ayahs: [
      { number: 1, arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ', transliteration: 'Bismillaahir-rahmaanir-rahiim.', translationId: 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.' },
      { number: 2, arabic: 'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَ', transliteration: 'Al-hamdu lillaahi rabbil-‘aalamiin.', translationId: 'Segala puji bagi Allah, Tuhan seluruh alam,' },
      { number: 3, arabic: 'الرَّحْمٰنِ الرَّحِيْمِ', transliteration: 'Ar-rahmaanir-rahiim.', translationId: 'Yang Maha Pengasih, Maha Penyayang,' },
      { number: 4, arabic: 'مٰلِكِ يَوْمِ الدِّيْنِ', transliteration: 'Maaliki yaumid-diin.', translationId: 'Pemilik hari pembalasan.' },
      { number: 5, arabic: 'اِيَّاكَ نَعْبُدُ وَاِيَّاكَ نَسْتَعِيْنُ', transliteration: 'Iyyaaka na‘budu wa iyyaaka nasta‘iin.', translationId: 'Hanya kepada Engkaulah kami menyembah dan hanya kepada Engkaulah kami mohon pertolongan.' },
      { number: 6, arabic: 'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيْمَ', transliteration: 'Ihdinash-shiraathal-mustaqiim.', translationId: 'Tunjukilah kami jalan yang lurus,' },
      { number: 7, arabic: 'صِرَاطَ الَّذِيْنَ اَنْعَمْتَ عَلَيْهِمْ ەۙ غَيْرِ الْمَغْضُوْبِ عَلَيْهِمْ وَلَا الضَّاۤلِّيْنَ', transliteration: 'Shiraathalladziina an‘amta ‘alaihim ghairil-maghdhuubi ‘alaihim wa ladh-dhaalliin.', translationId: '(yaitu) jalan orang-orang yang telah Engkau beri nikmat kepadanya; bukan (jalan) mereka yang dimurkai, dan bukan (pula jalan) mereka yang sesat.' },
    ],
  },
  {
    number: 103,
    name: 'Al-‘Asr',
    arabicName: 'العصر',
    meaning: 'Masa',
    revelation: 'Makkiyah',
    juz: 30,
    ayahCount: 3,
    sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    ayahs: [
      { number: 1, arabic: 'وَالْعَصْرِ', transliteration: 'Wal-‘ashr.', translationId: 'Demi masa,' },
      { number: 2, arabic: 'اِنَّ الْاِنْسَانَ لَفِيْ خُسْرٍ', transliteration: 'Innal-insaana lafii khusr.', translationId: 'sungguh, manusia berada dalam kerugian,' },
      { number: 3, arabic: 'اِلَّا الَّذِيْنَ اٰمَنُوْا وَعَمِلُوا الصّٰلِحٰتِ وَتَوَاصَوْا بِالْحَقِّ ەۙ وَتَوَاصَوْا بِالصَّبْرِ', transliteration: 'Illalladziina aamanuu wa ‘amilush-shaalihaati wa tawaashau bil-haqqi wa tawaashau bish-shabr.', translationId: 'kecuali orang-orang yang beriman dan mengerjakan kebajikan serta saling menasihati untuk kebenaran dan saling menasihati untuk kesabaran.' },
    ],
  },
  {
    number: 112,
    name: 'Al-Ikhlas',
    arabicName: 'الإخلاص',
    meaning: 'Memurnikan Keesaan Allah',
    revelation: 'Makkiyah',
    juz: 30,
    ayahCount: 4,
    sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    ayahs: [
      { number: 1, arabic: 'قُلْ هُوَ اللّٰهُ اَحَدٌ', transliteration: 'Qul huwallaahu ahad.', translationId: 'Katakanlah (Muhammad), “Dialah Allah, Yang Maha Esa.' },
      { number: 2, arabic: 'اَللّٰهُ الصَّمَدُ', transliteration: 'Allaahush-shamad.', translationId: 'Allah tempat meminta segala sesuatu.' },
      { number: 3, arabic: 'لَمْ يَلِدْ وَلَمْ يُوْلَدْ', transliteration: 'Lam yalid wa lam yuulad.', translationId: '(Allah) tidak beranak dan tidak pula diperanakkan.' },
      { number: 4, arabic: 'وَلَمْ يَكُنْ لَّهٗ كُفُوًا اَحَدٌ', transliteration: 'Wa lam yakun lahuu kufuwan ahad.', translationId: 'Dan tidak ada sesuatu yang setara dengan Dia.”' },
    ],
  },
  {
    number: 113,
    name: 'Al-Falaq',
    arabicName: 'الفلق',
    meaning: 'Subuh',
    revelation: 'Makkiyah',
    juz: 30,
    ayahCount: 5,
    sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    ayahs: [
      { number: 1, arabic: 'قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِ', transliteration: 'Qul a‘uudzu birabbil-falaq.', translationId: 'Katakanlah, “Aku berlindung kepada Tuhan yang menguasai subuh (fajar),' },
      { number: 2, arabic: 'مِنْ شَرِّ مَا خَلَقَ', transliteration: 'Min syarri maa khalaq.', translationId: 'dari kejahatan (makhluk yang) Dia ciptakan,' },
      { number: 3, arabic: 'وَمِنْ شَرِّ غَاسِقٍ اِذَا وَقَبَ', transliteration: 'Wa min syarri ghaasiqin idzaa waqab.', translationId: 'dan dari kejahatan malam apabila telah gelap gulita,' },
      { number: 4, arabic: 'وَمِنْ شَرِّ النَّفّٰثٰتِ فِى الْعُقَدِ', transliteration: 'Wa min syarrin-naffaatsaati fil-‘uqad.', translationId: 'dan dari kejahatan (perempuan-perempuan) penyihir yang meniup pada buhul-buhul (talinya),' },
      { number: 5, arabic: 'وَمِنْ شَرِّ حَاسِدٍ اِذَا حَسَدَ', transliteration: 'Wa min syarri haasidin idzaa hasad.', translationId: 'dan dari kejahatan orang yang dengki apabila dia dengki.”' },
    ],
  },
  {
    number: 114,
    name: 'An-Nas',
    arabicName: 'الناس',
    meaning: 'Manusia',
    revelation: 'Makkiyah',
    juz: 30,
    ayahCount: 6,
    sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    ayahs: [
      { number: 1, arabic: 'قُلْ اَعُوْذُ بِرَبِّ النَّاسِ', transliteration: 'Qul a‘uudzu birabbin-naas.', translationId: 'Katakanlah, “Aku berlindung kepada Tuhannya manusia,' },
      { number: 2, arabic: 'مَلِكِ النَّاسِ', transliteration: 'Malikin-naas.', translationId: 'Raja manusia,' },
      { number: 3, arabic: 'اِلٰهِ النَّاسِ', transliteration: 'Ilaahin-naas.', translationId: 'sembahan manusia,' },
      { number: 4, arabic: 'مِنْ شَرِّ الْوَسْوَاسِ ەۙ الْخَنَّاسِ', transliteration: 'Min syarril-waswaasil-khannaas.', translationId: 'dari kejahatan (bisikan) setan yang bersembunyi,' },
      { number: 5, arabic: 'الَّذِيْ يُوَسْوِسُ فِيْ صُدُوْرِ النَّاسِ', transliteration: 'Alladzii yuwaswisu fii shuduurin-naas.', translationId: 'yang membisikkan (kejahatan) ke dalam dada manusia,' },
      { number: 6, arabic: 'مِنَ الْجِنَّةِ وَالنَّاسِ', transliteration: 'Minal-jinnati wan-naas.', translationId: 'dari (golongan) jin dan manusia.”' },
    ],
  },
];

export interface VerifiedHadith {
  id: string;
  book: string;
  number: string;
  topic: string;
  title: string;
  arabic: string;
  translationId: string;
  narrator: string;
  grade: 'Sahih' | 'Hasan';
  explanation: string;
  reviewerStatus: 'approved';
}

const VERIFIED_HADITHS: VerifiedHadith[] = [
  {
    id: 'bukhari-niat-1',
    book: 'Sahih Bukhari',
    number: 'No. 1',
    topic: 'Niat & Keikhlasan',
    title: 'Setiap Amal Tergantung Niatnya',
    arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
    translationId: '“Sesungguhnya setiap amal perbuatan tergantung pada niatnya, dan setiap orang hanya mendapatkan sesuai dengan apa yang ia niatkan.”',
    narrator: 'Umar bin Khattab RA',
    grade: 'Sahih',
    explanation: 'Landasan utama keikhlasan dan integritas dalam ibadah maupun muamalah sehari-hari.',
    reviewerStatus: 'approved',
  },
  {
    id: 'muslim-lisan-47',
    book: 'Sahih Muslim',
    number: 'No. 47',
    topic: 'Etika Digital & Lisan',
    title: 'Berkata Baik atau Diam',
    arabic: 'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ',
    translationId: '“Barang siapa beriman kepada Allah dan hari akhir, hendaklah ia berkata yang baik atau hendaklah ia diam.”',
    narrator: 'Abu Hurairah RA',
    grade: 'Sahih',
    explanation: 'Prinsip dasar komunikasi santun, anti-hoaks, dan akhlak digital di media sosial.',
    reviewerStatus: 'approved',
  },
  {
    id: 'bukhari-sedekah-tanaman',
    book: 'Sahih Bukhari',
    number: 'No. 2320',
    topic: 'Lingkungan & Ekoteologi',
    title: 'Menanam Pohon Bernilai Sedekah',
    arabic: 'مَا مِنْ مُسْلِمٍ يَغْرِسُ غَرْسًا أَوْ يَزْرَعُ زَرْعًا فَيَأْكُلُ مِنْهُ طَيْرٌ أَوْ إِنْسَانٌ أَوْ بَهِيمَةٌ إِلَّا كَانَ لَهُ بِهِ صَدَقَةٌ',
    translationId: '“Tidaklah seorang Muslim menanam pohon atau bercocok tanam lalu dimakan oleh burung, manusia, atau hewan, melainkan hal itu menjadi sedekah baginya.”',
    narrator: 'Anas bin Malik RA',
    grade: 'Sahih',
    explanation: 'Dasar ekoteologi Green Islam tentang penghijauan dan keberlanjutan alam sebagai amal jariyah.',
    reviewerStatus: 'approved',
  },
  {
    id: 'tirmidzi-amanah-1209',
    book: 'Jami’ At-Tirmidzi',
    number: 'No. 1209',
    topic: 'Ekonomi & Amanah',
    title: 'Pedagang Jujur dan Amanah',
    arabic: 'التَّاجِرُ الصَّدُوقُ الأَمِينُ مَعَ النَّبِيِّينَ وَالصِّدِّيقِينَ وَالشُّهَدَاءِ',
    translationId: '“Pedagang yang jujur dan amanah akan bersama para nabi, orang-orang yang jujur (shiddiqin), dan para syuhada.”',
    narrator: 'Abu Sa’id Al-Khudri RA',
    grade: 'Hasan',
    explanation: 'Mendorong transparansi pencatatan keuangan, keadilan transaksi, dan anti-manipulasi.',
    reviewerStatus: 'approved',
  },
];

@Injectable()
export class QuranHadithService {
  constructor(
    @InjectModel(QuranBookmark.name)
    private readonly quranBookmarkModel: Model<QuranBookmarkDocument>,
    @InjectModel(HadithBookmark.name)
    private readonly hadithBookmarkModel: Model<HadithBookmarkDocument>,
    private readonly auditService: AuditService,
  ) {}

  private readonly surahCache = new Map<number, VerifiedSurah>();

  listSurahs(search?: string) {
    const q = (search || '').trim().toLowerCase();
    const items = ALL_114_SURAH_META.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.meaning.toLowerCase().includes(q) ||
        String(s.number) === q,
    ).map((s) => ({
      ...s,
      sourceReference: 'Mushaf Standar Indonesia — Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI',
    }));

    return {
      totalSurahs: 114,
      totalJuz: 30,
      totalPagesMushaf: 604,
      sourceNotice: 'Teks Arab Uthmani & terjemahan bersumber dari Lajnah Pentashihan Mushaf Al-Qur’an Kemenag RI.',
      items,
    };
  }

  async getSurahDetail(surahNumber: number) {
    const meta = ALL_114_SURAH_META.find((s) => s.number === surahNumber);
    if (!meta) {
      throw new NotFoundException('Nomor surah tidak valid (1–114).');
    }
    const cached = this.surahCache.get(surahNumber);
    if (cached) return cached;

    try {
      const fetchWithTimeout = async <T>(url: string, ms = 6000): Promise<T> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as T;
        } finally {
          clearTimeout(timer);
        }
      };

      const fromEquran = async (): Promise<VerifiedSurah> => {
        const json = await fetchWithTimeout<{
          data?: {
            ayat?: Array<{
              nomorAyat: number;
              teksArab: string;
              teksLatin: string;
              teksIndonesia: string;
            }>;
          };
        }>(`https://equran.id/api/v2/surat/${surahNumber}`);
        if (!json.data?.ayat?.length) throw new Error('empty');
        return {
          ...meta,
          sourceReference: 'Mushaf Standar Indonesia — Terjemahan Kemenag RI (eQuran.id)',
          ayahs: json.data.ayat.map((a) => ({
            number: a.nomorAyat,
            arabic: a.teksArab,
            transliteration: a.teksLatin,
            translationId: a.teksIndonesia,
          })),
        };
      };

      const fromJsDelivr = async (): Promise<VerifiedSurah> => {
        const [ar, id] = await Promise.all([
          fetchWithTimeout<{ chapter?: Array<{ verse: number; text: string }> }>(
            `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ara-quranuthmani/${surahNumber}.json`,
          ),
          fetchWithTimeout<{ chapter?: Array<{ verse: number; text: string }> }>(
            `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ind-indonesianislam/${surahNumber}.json`,
          ),
        ]);
        const arList = ar.chapter ?? [];
        const idList = id.chapter ?? [];
        if (!arList.length) throw new Error('empty');
        return {
          ...meta,
          sourceReference: 'Mushaf Utsmani & Terjemahan Bahasa Indonesia (CDN Terverifikasi)',
          ayahs: arList.map((a, idx) => ({
            number: a.verse,
            arabic: a.text,
            transliteration: '',
            translationId: idList[idx]?.text ?? '',
          })),
        };
      };

      const detail = await Promise.any([fromEquran(), fromJsDelivr()]);
      this.surahCache.set(surahNumber, detail);
      return detail;
    } catch {
      // Fallback to local verified collection
    }

    const found = VERIFIED_SURAHS.find((s) => s.number === surahNumber);
    if (found) return found;
    throw new NotFoundException('Surah sedang tidak dapat dimuat secara online.');
  }

  calculateKhatamPlan(dto: CalculateKhatamTargetDto) {
    const totalPages = 604;
    const remainingPages = Math.max(0, totalPages - (dto.completedPages || 0));
    const pagesPerDay = Math.ceil(remainingPages / dto.targetDays);
    const pagesPerPrayer = Number((pagesPerDay / 5).toFixed(1));
    return {
      totalPagesMushaf: totalPages,
      remainingPages,
      targetDays: dto.targetDays,
      pagesPerDay,
      pagesPerPrayer,
      recommendation: `Target membaca ${pagesPerDay} halaman/hari (~${pagesPerPrayer} halaman setiap selesai salat fardu) untuk khatam dalam ${dto.targetDays} hari.`,
    };
  }

  async addQuranBookmark(userId: string, userRole: string, dto: CreateQuranBookmarkDto) {
    const doc = await this.quranBookmarkModel
      .findOneAndUpdate(
        { userId: new Types.ObjectId(userId), surahNumber: dto.surahNumber, ayahNumber: dto.ayahNumber },
        {
          $set: {
            surahName: dto.surahName.trim(),
            reflectionNote: dto.reflectionNote?.trim() || null,
          },
        },
        { upsert: true, new: true },
      )
      .lean()
      .exec();

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'QURAN_BOOKMARK_SAVED',
      module: 'smart-quran',
      resourceType: 'QuranBookmark',
      resourceId: doc?._id.toString() || `${dto.surahNumber}:${dto.ayahNumber}`,
      status: 'success',
    });

    return {
      id: doc?._id.toString(),
      surahNumber: dto.surahNumber,
      surahName: dto.surahName,
      ayahNumber: dto.ayahNumber,
      reflectionNote: dto.reflectionNote || null,
    };
  }

  async listQuranBookmarks(userId: string) {
    const docs = await this.quranBookmarkModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ updatedAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      surahNumber: d.surahNumber,
      surahName: d.surahName,
      ayahNumber: d.ayahNumber,
      reflectionNote: d.reflectionNote,
    }));
  }

  async deleteQuranBookmark(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Bookmark tidak ditemukan.');
    const doc = await this.quranBookmarkModel.findById(id).exec();
    if (!doc) throw new NotFoundException('Bookmark tidak ditemukan.');
    assertOwnership(doc.userId, userId, 'bookmark Al-Qur’an');
    await doc.deleteOne();
    return { id };
  }

  // === Smart Hadith ===
  listHadiths(params: { book?: string; topic?: string; search?: string }) {
    const q = (params.search || '').trim().toLowerCase();
    const items = VERIFIED_HADITHS.filter((h) => {
      if (params.book && params.book !== 'all' && h.book !== params.book) return false;
      if (params.topic && params.topic !== 'all' && h.topic !== params.topic) return false;
      if (!q) return true;
      return (
        h.title.toLowerCase().includes(q) ||
        h.translationId.toLowerCase().includes(q) ||
        h.topic.toLowerCase().includes(q) ||
        h.narrator.toLowerCase().includes(q)
      );
    });

    return {
      books: Array.from(new Set(VERIFIED_HADITHS.map((h) => h.book))),
      topics: Array.from(new Set(VERIFIED_HADITHS.map((h) => h.topic))),
      reviewPolicy: 'Seluruh matan, perawi, derajat, dan syarah ringkas telah ditinjau Content Reviewer.',
      items,
    };
  }

  async toggleHadithBookmark(userId: string, hadithId: string) {
    const hadith = VERIFIED_HADITHS.find((h) => h.id === hadithId);
    if (!hadith) throw new NotFoundException('Hadis tidak ditemukan.');

    const existing = await this.hadithBookmarkModel
      .findOne({ userId: new Types.ObjectId(userId), hadithId })
      .exec();

    if (existing) {
      await existing.deleteOne();
      return { bookmarked: false, hadithId };
    }

    await this.hadithBookmarkModel.create({
      userId: new Types.ObjectId(userId),
      hadithId,
      book: hadith.book,
      title: hadith.title,
    });
    return { bookmarked: true, hadithId };
  }

  async listHadithBookmarks(userId: string) {
    const docs = await this.hadithBookmarkModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => ({ id: d._id.toString(), hadithId: d.hadithId, book: d.book, title: d.title }));
  }
}
