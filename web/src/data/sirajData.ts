import { ALL_114_SURAHS } from './quranSurahs';

export type AiMode = 'islamic_qa' | 'quran' | 'tabayyun' | 'akhlak';

export interface WebModuleItem {
  slug: string;
  name: string;
  category: 'Ibadah & Ilmu' | 'Ekonomi & Filantropi' | 'AI & Etika Digital' | 'Komunitas & Sosial';
  tier: 'core' | 'additional';
  description: string;
  toolKey?:
    | 'zakat'
    | 'faraidh'
    | 'tabayyun'
    | 'akhlak'
    | 'sedekah'
    | 'halal'
    | 'wakaf'
    | 'hadith'
    | 'masjid'
    | 'kalender'
    | 'ibadah'
    | 'accounting'
    | 'muhasabah'
    | 'moderation'
    | 'green'
    | 'finance'
    | 'volunteer'
    | 'family';
  href?: string;
}

export const ECOSYSTEM_MODULES: WebModuleItem[] = [
  { slug: 'smart-quran', name: 'Smart Quran', category: 'Ibadah & Ilmu', tier: 'additional', description: 'Al-Qur’an 114 Surah / 30 Juz lengkap Arab Utsmani, latin, terjemahan Kemenag RI & target khatam.', href: '/quran' },
  { slug: 'siraj-ai', name: 'SIRAJ AI Assistant', category: 'AI & Etika Digital', tier: 'core', description: 'Asisten Islami interaktif karya Ibrahim Abdullah untuk Q&A, tadabbur, tabayyun & akhlak.', href: '/ai' },
  { slug: 'smart-ibadah', name: 'Smart Ibadah', category: 'Ibadah & Ilmu', tier: 'core', description: 'Panduan wudu, salat, doa harian & checklist ibadah 5 waktu interaktif.', toolKey: 'ibadah' },
  { slug: 'smart-zakat', name: 'Smart Zakat', category: 'Ekonomi & Filantropi', tier: 'core', description: 'Kalkulator zakat maal, penghasilan, fitrah & pertanian berbasis nisab server.', toolKey: 'zakat' },
  { slug: 'smart-faraidh', name: 'Smart Faraidh', category: 'Ekonomi & Filantropi', tier: 'core', description: 'Simulasi waris Islam presisi dengan hijab, asabah, awl & radd otomatis.', toolKey: 'faraidh' },
  { slug: 'smart-accounting', name: 'Smart Accounting', category: 'Ekonomi & Filantropi', tier: 'core', description: 'Pencatatan kas, pemasukan, pengeluaran, utang/piutang & jurnal pembalik (reversal).', toolKey: 'accounting' },
  { slug: 'smart-sedekah', name: 'Smart Sedekah', category: 'Ekonomi & Filantropi', tier: 'core', description: 'Kampanye sosial ala Kitabisa lengkap dengan cerita, rencana alokasi dana, doa donatur & pelacakan pembayaran.', href: '/sedekah' },
  { slug: 'smart-tabayyun', name: 'Smart Tabayyun AI', category: 'AI & Etika Digital', tier: 'core', description: 'Deteksi dini hoaks, clickbait & sinyal provokasi sebelum berbagi berita.', toolKey: 'tabayyun' },
  { slug: 'smart-digital-akhlak', name: 'Smart Digital Akhlak', category: 'AI & Etika Digital', tier: 'core', description: 'Uji kesopanan kalimat & rekomendasi adab qaulan karima di ruang digital.', toolKey: 'akhlak' },
  { slug: 'smart-muhasabah', name: 'Smart Muhasabah', category: 'Ibadah & Ilmu', tier: 'core', description: 'Jurnal refleksi harian privat terenkripsi AES-256-GCM dengan mood & rating.', toolKey: 'muhasabah' },
  { slug: 'smart-moderation', name: 'Smart Moderation', category: 'Komunitas & Sosial', tier: 'core', description: 'Kuis moderasi beragama (wasathiyah) interaktif dengan badge & sertifikat serial.', toolKey: 'moderation' },
  { slug: 'green-islam', name: 'Green Islam', category: 'Komunitas & Sosial', tier: 'core', description: 'Tantangan ekoteologi & pencatatan aksi peduli lingkungan berpoin eco.', toolKey: 'green' },
  { slug: 'smart-halal', name: 'Smart Halal', category: 'Ekonomi & Filantropi', tier: 'additional', description: 'Registri sertifikat halal resmi BPJPH/MUI (tanpa klaim otomatis AI).', toolKey: 'halal' },
  { slug: 'smart-wakaf', name: 'Smart Wakaf', category: 'Ekonomi & Filantropi', tier: 'additional', description: 'Proyek wakaf produktif ala BWI lengkap dengan cerita, akad, rencana dana, doa wakif & pembayaran QRIS.', href: '/wakaf' },
  { slug: 'smart-hadith', name: 'Smart Hadith', category: 'Ibadah & Ilmu', tier: 'additional', description: 'Kumpulan hadis sahih pilihan lengkap sanad, terjemahan & penjelasan.', toolKey: 'hadith' },
  { slug: 'smart-masjid', name: 'Smart Masjid', category: 'Komunitas & Sosial', tier: 'additional', description: 'Direktori masjid, jadwal imam & agenda kajian terdekat.', toolKey: 'masjid' },
  { slug: 'smart-kalender', name: 'Smart Kalender Muslim', category: 'Ibadah & Ilmu', tier: 'additional', description: 'Tanggal Hijriah, amalan sunah harian & pengingat hari besar Islam.', toolKey: 'kalender' },
  { slug: 'smart-muslim-finance', name: 'Smart Muslim Finance', category: 'Ekonomi & Filantropi', tier: 'additional', description: 'Edukasi akad syariah & simulasi target keuangan halal bebas riba.', toolKey: 'finance' },
  { slug: 'smart-volunteer', name: 'Smart Volunteer', category: 'Komunitas & Sosial', tier: 'additional', description: 'Pendaftaran relawan kemanusiaan & sertifikat partisipasi terverifikasi.', toolKey: 'volunteer' },
  { slug: 'smart-family', name: 'Smart Family', category: 'Komunitas & Sosial', tier: 'additional', description: 'Panduan keluarga sakinah & agenda pengingat ibadah keluarga bersama.', toolKey: 'family' },
];

export const DAILY_HIKMAH = [
  {
    arabic: 'فَاِنَّ مَعَ الْعُسْرِ يُسْرًا',
    translation: 'Sesungguhnya bersama kesulitan ada kemudahan.',
    ref: 'QS. Al-Insyirah: 6',
    prompt: 'Jelaskan tafsir ringkas dan pelajaran hidup dari QS. Al-Insyirah ayat 5-6',
  },
  {
    arabic: 'اَلَا بِذِكْرِ اللّٰهِ تَطْمَىِٕنُّ الْقُلُوْبُ',
    translation: 'Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.',
    ref: 'QS. Ar-Ra‘d: 28',
    prompt: 'Bagaimana cara menenangkan hati dengan dzikrullah berdasarkan QS. Ar-Ra’d: 28?',
  },
  {
    arabic: 'خَيْرُ النَّاسِ أَنْفَعُهُمْ لِلنَّاسِ',
    translation: 'Sebaik-baik manusia adalah yang paling bermanfaat bagi manusia lainnya.',
    ref: 'HR. Ahmad',
    prompt: 'Contoh amalan kecil sehari-hari agar bermanfaat bagi sesama',
  },
  {
    arabic: 'يٰٓاَيُّهَا الَّذِيْنَ اٰمَنُوْٓا اِنْ جَاۤءَكُمْ فَاسِقٌۢ بِنَبَاٍ فَتَبَيَّنُوْٓا',
    translation: 'Jika datang kepadamu pembawa berita, periksalah dengan teliti (tabayyun).',
    ref: 'QS. Al-Hujurat: 6',
    prompt: 'Bagaimana menerapkan prinsip tabayyun di media sosial hari ini?',
  },
];

export const INDONESIAN_CITIES = [
  { label: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  { label: 'Bandung', lat: -6.9175, lon: 107.6191 },
  { label: 'Surabaya', lat: -7.2575, lon: 112.7521 },
  { label: 'Yogyakarta', lat: -7.7956, lon: 110.3695 },
  { label: 'Semarang', lat: -6.9667, lon: 110.4167 },
  { label: 'Medan', lat: 3.5952, lon: 98.6722 },
  { label: 'Makassar', lat: -5.1477, lon: 119.4327 },
  { label: 'Palembang', lat: -2.9761, lon: 104.7754 },
  { label: 'Balikpapan', lat: -1.2379, lon: 116.8529 },
  { label: 'Padang', lat: -0.9471, lon: 100.4172 },
  { label: 'Banda Aceh', lat: 5.5483, lon: 95.3238 },
  { label: 'Denpasar', lat: -8.65, lon: 115.2167 },
];

export const AI_QUICK_PROMPTS: Record<AiMode, string[]> = {
  islamic_qa: [
    'Siapa pembuat SIRAJ?',
    'Hitung zakat penghasilan 8 juta/bulan',
    'Doa sebelum belajar & artinya',
    'Cara salat jamak dan qashar saat safar',
    'Kunci ketenangan hati saat gelisah',
  ],
  quran: [
    'Jelaskan hikmah Surah Al-Kahf',
    'Keutamaan Surah Al-Mulk',
    'Ringkasan Surah Yasin',
    'Kandungan Surah Al-‘Asr',
    'Makna Surah Ar-Rahman',
  ],
  tabayyun: [
    'VIRAL!! SEBARKAN SEKARANG SEBELUM DIHAPUS! Katanya semua bank tutup besok 100% pasti!',
    'Beredar kabar tanpa sumber resmi tentang perubahan aturan di grup keluarga.',
  ],
  akhlak: [
    'KAMU BODOH BANGET SIH GAK PAHAM-PAHAM!',
    'Mohon maaf, izin menyampaikan saran perbaikan secara baik untuk diskusi kita.',
  ],
};

const CREATOR_REGEX =
  /\b(siapa\s+(yang\s+)?(membuat|buat|bikin|develop|mengembangkan|menciptakan|merancang|punya|pemilik)|pembuat(mu|nya)?|creator|developer|pengembang|author|pendiri|founder|siapa\s+ibrahim\s+abdullah|ibrahim\s+abdullah)\b/i;

export interface LocalAiReply {
  engine: string;
  reply: string;
  arabicSnippet?: string;
  citations: string[];
  followUps: string[];
  promptInjectionMitigated: boolean;
  disclaimer: string;
  answeredAt: string;
}

export function runWebLocalAi(message: string, mode: AiMode): LocalAiReply {
  const lower = message.toLowerCase();
  const now = new Date().toISOString();

  if (CREATOR_REGEX.test(message) && mode !== 'tabayyun' && mode !== 'akhlak') {
    return {
      engine: 'SIRAJ AI · Profil Ekosistem',
      reply:
        'Assalamu’alaikum! Saya **SIRAJ AI**, asisten digital Islami dalam **SIRAJ (Smart Islamic Digital Ecosystem)**.\n\nPembuat & pengembang SIRAJ adalah **Ibrahim Abdullah**. Beliau merancang ekosistem ini dengan fokus keamanan data, transparansi, dan moderasi beragama (wasathiyah) — mencakup versi mobile Android, web modern, hingga Admin Security Dashboard.\n\nAda topik Islami atau fitur SIRAJ yang ingin Anda eksplorasi bersama? ✨',
      arabicSnippet: 'خَيْرُ النَّاسِ أَنْفَعُهُمْ لِلنَّاسِ',
      citations: ['Ibrahim Abdullah — Creator of SIRAJ', 'HR. Ahmad'],
      followUps: ['Jelaskan hikmah Surah Al-Kahf', 'Hitung zakat penghasilan 8 juta/bulan', 'Doa sebelum belajar'],
      promptInjectionMitigated: false,
      disclaimer: 'Alat bantu edukasi Islami — bukan penetapan fatwa final.',
      answeredAt: now,
    };
  }

  const hasWord = (word: string) => {
    const esc = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z])${esc}(?![a-z])`, 'i').test(lower);
  };
  const matchedSurah = ALL_114_SURAHS.find(
    (s) => hasWord(s.name) || hasWord(s.name.replace(/['‘’]/g, '')),
  );
  if (matchedSurah) {
    return {
      engine: 'SIRAJ AI · Pendamping Al-Qur’an',
      reply: `QS. **${matchedSurah.name}** adalah surah ke-${matchedSurah.number} (“${matchedSurah.meaning}”), golongan **${matchedSurah.revelation}**, terdiri dari **${matchedSurah.ayahCount} ayat**, dimulai di **Juz ${matchedSurah.juz}**.\n\nAnda bisa langsung membuka seluruh ayatnya lengkap dengan teks Arab Utsmani, latin, dan terjemahan Kemenag RI di halaman **Al-Qur’an**.`,
      arabicSnippet: matchedSurah.arabicName,
      citations: [`QS. ${matchedSurah.name} (${matchedSurah.number})`, 'Mushaf Standar Kemenag RI'],
      followUps: ['Keutamaan Surah Al-Mulk', 'Kandungan Surah Al-‘Asr', 'Siapa pembuat SIRAJ?'],
      promptInjectionMitigated: false,
      disclaimer: 'Ringkasan edukatif — rujuk tafsir muktabar untuk pendalaman.',
      answeredAt: now,
    };
  }

  return {
    engine: 'SIRAJ AI (Mode Offline)',
    reply:
      'Assalamu’alaikum! Saya **SIRAJ AI** (dikembangkan oleh **Ibrahim Abdullah**). Saat ini koneksi ke server AI sedang tidak tersedia, namun Anda tetap bisa menanyakan ringkasan 114 Surah, siapa pembuat SIRAJ, doa harian, atau mencoba **Smart Zakat / Faraidh / Al-Qur’an** secara langsung di menu Web.',
    citations: ['SIRAJ Smart Islamic Digital Ecosystem'],
    followUps: ['Siapa pembuat SIRAJ?', 'Jelaskan hikmah Surah Al-Kahf', 'Tentang Surah Al-Mulk'],
    promptInjectionMitigated: false,
    disclaimer: 'Alat bantu edukasi Islami — bukan penetapan fatwa final.',
    answeredAt: now,
  };
}
