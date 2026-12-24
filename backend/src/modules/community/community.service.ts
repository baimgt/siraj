import * as crypto from 'crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VolunteerRegistration,
  VolunteerRegistrationDocument,
} from './schemas/volunteer-registration.schema';
import { AuditService } from '../audit/audit.service';

export interface MasjidItem {
  slug: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lon: number;
  facilities: string[];
  imamSchedule: string;
  kajianSchedule?: Array<{ day: string; topic: string; speaker: string }>;
  announcement?: string;
  source: 'directory' | 'openstreetmap';
  distanceKm?: number;
}

const MASJID_DIRECTORY: MasjidItem[] = [
  {
    slug: 'masjid-istiqlal-jakarta',
    name: 'Masjid Istiqlal',
    city: 'Jakarta Pusat',
    address: 'Jl. Taman Wijaya Kusuma, Pasar Baru, Jakarta Pusat',
    lat: -6.1702,
    lon: 106.8314,
    facilities: ['Ramah Disabilitas', 'Perpustakaan Islam', 'Area Parkir Luas', 'Ruang Kajian', 'Klinik'],
    imamSchedule: 'Imam Rawatib Harian & Imam Besar Terjadwal',
    kajianSchedule: [
      { day: 'Sabtu 09:00 WIB', topic: 'Kajian Tafsir & Moderasi Beragama', speaker: 'Tim Ulama Istiqlal' },
      { day: 'Ahad 06:00 WIB', topic: 'Kuliah Subuh & Fikih Muamalah', speaker: 'Dr. H. Ahmad Fauzi' },
    ],
    announcement: 'Pendaftaran peserta itikaf & bakti sosial bersih lingkungan dibuka setiap akhir pekan.',
    source: 'directory',
  },
  {
    slug: 'masjid-agung-al-azhar-jakarta',
    name: 'Masjid Agung Al-Azhar',
    city: 'Jakarta Selatan',
    address: 'Jl. Sisingamangaraja No.1, Kebayoran Baru, Jakarta Selatan',
    lat: -6.2351,
    lon: 106.7993,
    facilities: ['Area Parkir Luas', 'Perpustakaan', 'Aula Kajian', 'Ramah Anak', 'Klinik'],
    imamSchedule: 'Imam Rawatib 5 Waktu & Jumat Terjadwal',
    source: 'directory',
  },
  {
    slug: 'masjid-islamic-center-jakarta',
    name: 'Masjid Raya Jakarta Islamic Centre',
    city: 'Jakarta Utara',
    address: 'Jl. Kramat Jaya, Tugu Utara, Koja, Jakarta Utara',
    lat: -6.1225,
    lon: 106.9178,
    facilities: ['Area Parkir Luas', 'Ruang Seminar', 'Perpustakaan', 'Wisma Tamu'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-salman-itb-bandung',
    name: 'Masjid Salman ITB',
    city: 'Bandung',
    address: 'Jl. Ganesa No.7, Lb. Siliwangi, Coblong, Kota Bandung',
    lat: -6.8938,
    lon: 107.6114,
    facilities: ['Kantin Halal Terverifikasi', 'Co-working Mahasiswa', 'Perpustakaan', 'Area Ramah Anak'],
    imamSchedule: 'Imam Muda & Qari Terjadwal',
    kajianSchedule: [
      { day: 'Rabu 16:00 WIB', topic: 'Teknologi, AI & Etika Digital Islam', speaker: 'Forum Cendekiawan Salman' },
      { day: 'Jumat 13:00 WIB', topic: 'Kajian Green Islam & Ekoteologi', speaker: 'Tim Rumah Amal' },
    ],
    announcement: 'Program pembinaan mahasiswa & layanan konsultasi zakat aktif setiap Senin–Jumat.',
    source: 'directory',
  },
  {
    slug: 'masjid-jogokariyan-yogyakarta',
    name: 'Masjid Jogokariyan',
    city: 'Yogyakarta',
    address: 'Jl. Jogokaryan No.36, Mantrijeron, Kota Yogyakarta',
    lat: -7.824,
    lon: 110.3651,
    facilities: ['Saldo Kas Transparan', 'Penginapan Musafir', 'Klinik Jamaah', 'Air Minum Gratis'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    kajianSchedule: [
      { day: 'Kamis Ba’da Maghrib', topic: 'Manajemen Masjid Transparan & Pemberdayaan Umat', speaker: 'Takmir Masjid Jogokariyan' },
    ],
    announcement: 'Laporan keuangan masjid diumumkan secara terbuka setiap pekan.',
    source: 'directory',
  },
  {
    slug: 'masjid-gedhe-kauman-yogyakarta',
    name: 'Masjid Gedhe Kauman',
    city: 'Yogyakarta',
    address: 'Alun-Alun Barat, Ngupasan, Gondomanan, Kota Yogyakarta',
    lat: -7.8041,
    lon: 110.3627,
    facilities: ['Cagar Budaya', 'Area Wudu Luas', 'Halaman Parkir', 'Ruang Kajian'],
    imamSchedule: 'Abdi Dalem & Imam Rawatib',
    source: 'directory',
  },
  {
    slug: 'masjid-nasional-al-akbar-surabaya',
    name: 'Masjid Nasional Al-Akbar',
    city: 'Surabaya',
    address: 'Jl. Masjid Al-Akbar Timur No.1, Pagesangan, Surabaya',
    lat: -7.3366,
    lon: 112.7151,
    facilities: ['Menara Pandang', 'Ramah Disabilitas', 'Area Parkir Luas', 'Klinik', 'Perpustakaan'],
    imamSchedule: 'Imam Besar & Rawatib Terjadwal',
    source: 'directory',
  },
  {
    slug: 'masjid-sunan-ampel-surabaya',
    name: 'Masjid Agung Sunan Ampel',
    city: 'Surabaya',
    address: 'Jl. Ampel Masjid No.53, Semampir, Kota Surabaya',
    lat: -7.23,
    lon: 112.743,
    facilities: ['Masjid Bersejarah', 'Area Ziarah', 'Kran Wudu Luas', 'Akses 24 Jam'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-agung-jawa-tengah-semarang',
    name: 'Masjid Agung Jawa Tengah (MAJT)',
    city: 'Semarang',
    address: 'Jl. Gajah Raya, Sambirejo, Gayamsari, Semarang',
    lat: -6.9839,
    lon: 110.4451,
    facilities: ['Payung Otomatis', 'Perpustakaan', 'Penginapan', 'Area Parkir Luas', 'Museum'],
    imamSchedule: 'Imam Besar & Qari Terjadwal',
    source: 'directory',
  },
  {
    slug: 'masjid-raya-al-mashun-medan',
    name: 'Masjid Raya Al-Mashun',
    city: 'Medan',
    address: 'Jl. Mahkamah No.74c, Medan Kota, Kota Medan',
    lat: 3.5753,
    lon: 98.6873,
    facilities: ['Arsitektur Bersejarah', 'Area Wudu Nyaman', 'Parkir Jamaah'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-99-kubah-makassar',
    name: 'Masjid 99 Kubah Asmaul Husna',
    city: 'Makassar',
    address: 'Kawasan CPI, Jl. Metro Tanjung Bunga, Makassar',
    lat: -5.1449,
    lon: 119.4063,
    facilities: ['Ikon Wisata Religi', 'Pelataran Luas', 'Area Parkir', 'Pemandangan Pantai'],
    imamSchedule: 'Imam Rawatib Terjadwal',
    source: 'directory',
  },
  {
    slug: 'masjid-al-markaz-makassar',
    name: 'Masjid Al-Markaz Al-Islami',
    city: 'Makassar',
    address: 'Jl. Masjid Raya No.57, Bontoala, Kota Makassar',
    lat: -5.1282,
    lon: 119.4232,
    facilities: ['Islamic Center', 'Ruang Kajian Besar', 'Perpustakaan', 'Area Parkir Luas'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-raya-baiturrahman-aceh',
    name: 'Masjid Raya Baiturrahman',
    city: 'Banda Aceh',
    address: 'Jl. Moh. Jam No.1, Kampung Baru, Baiturrahman, Banda Aceh',
    lat: 5.5536,
    lon: 95.3173,
    facilities: ['Payung Elektrik', 'Parkir Bawah Tanah', 'Ramah Disabilitas', 'Area Wudu Luas'],
    imamSchedule: 'Imam Besar & Rawatib Harian',
    source: 'directory',
  },
  {
    slug: 'masjid-raya-sumbar-padang',
    name: 'Masjid Raya Syekh Ahmad Khatib Al-Minangkabawi',
    city: 'Padang',
    address: 'Jl. Khatib Sulaiman, Alai Parak Kopi, Kota Padang',
    lat: -0.9242,
    lon: 100.3624,
    facilities: ['Tahan Gempa', 'Arsitektur Minang', 'Area Parkir Luas', 'Ruang Kajian'],
    imamSchedule: 'Imam Rawatib & Qari Harian',
    source: 'directory',
  },
  {
    slug: 'masjid-agung-palembang',
    name: 'Masjid Agung Sultan Mahmud Badaruddin Jayo Wikramo',
    city: 'Palembang',
    address: 'Jl. Jend. Sudirman, 19 Ilir, Bukit Kecil, Palembang',
    lat: -2.9879,
    lon: 104.7595,
    facilities: ['Cagar Budaya', 'Area Wudu Luas', 'Parkir Pusat Kota'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-madinatul-iman-balikpapan',
    name: 'Masjid Madinatul Iman (Islamic Center)',
    city: 'Balikpapan',
    address: 'Jl. Syarifuddin Yoes, Sepinggan, Balikpapan Selatan',
    lat: -1.2367,
    lon: 116.8682,
    facilities: ['Islamic Center', 'Area Parkir Luas', 'Ruang Kajian', 'Ramah Keluarga'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-agung-sudirman-denpasar',
    name: 'Masjid Agung Sudirman',
    city: 'Denpasar',
    address: 'Jl. PB Sudirman No.58, Dangin Puri Klod, Denpasar',
    lat: -8.6725,
    lon: 115.2202,
    facilities: ['Pusat Dakwah Denpasar', 'Area Parkir', 'Wudu Nyaman'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-raya-sheikh-zayed-solo',
    name: 'Masjid Raya Sheikh Zayed',
    city: 'Surakarta (Solo)',
    address: 'Jl. Ahmad Yani No.128, Gilingan, Banjarsari, Surakarta',
    lat: -7.5546,
    lon: 110.828,
    facilities: ['Ramah Disabilitas', 'Perpustakaan', 'Area Parkir Luas', 'Taman Islami', 'Ber-AC'],
    imamSchedule: 'Imam Rawatib & Qari Internasional',
    source: 'directory',
  },
  {
    slug: 'masjid-terapung-bj-habibie-parepare',
    name: 'Masjid Terapung B.J. Habibie',
    city: 'Kota Parepare',
    address: 'Jl. Mattirotasi / Jl. Pinggir Laut, Kel. Cappa Galung, Kec. Bacukiki Barat, Kota Parepare, Sulawesi Selatan 91122',
    lat: -4.0372703,
    lon: 119.6251354,
    facilities: ['Ikon Wisata Religi', 'Pemandangan Teluk Parepare', 'Kapasitas ±1.000 Jamaah', 'Area Wudu & Parkir'],
    imamSchedule: 'Imam Rawatib 5 Waktu & Kegiatan Keagamaan',
    announcement: 'Masjid ikonik di pesisir Teluk Parepare yang terinspirasi arsitektur Hagia Sophia.',
    source: 'directory',
  },
  {
    slug: 'masjid-islamic-center-parepare',
    name: 'Masjid Islamic Center Kota Parepare',
    city: 'Kota Parepare',
    address: 'Kawasan Islamic Center, Kota Parepare, Sulawesi Selatan',
    lat: -4.0154819,
    lon: 119.6239383,
    facilities: ['Islamic Center', 'Area Parkir Luas', 'Ruang Kajian', 'Salat 5 Waktu'],
    imamSchedule: 'Imam Rawatib 5 Waktu & Agenda Keagamaan Kota',
    source: 'directory',
  },
  {
    slug: 'masjid-agung-kota-parepare',
    name: 'Masjid Agung Kota Parepare',
    city: 'Kota Parepare',
    address: 'Jl. Jend. Ahmad Yani, Kota Parepare, Sulawesi Selatan',
    lat: -4.0097678,
    lon: 119.6365392,
    facilities: ['Masjid Agung Kota', 'Area Wudu Luas', 'Parkir Jamaah', 'Ruang Kajian'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
  {
    slug: 'masjid-raya-parepare',
    name: 'Masjid Raya Parepare',
    city: 'Kota Parepare',
    address: 'Kawasan Pusat Kota, Parepare, Sulawesi Selatan',
    lat: -4.0094802,
    lon: 119.6219377,
    facilities: ['Masjid Raya', 'Area Wudu Nyaman', 'Parkir Jamaah'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    source: 'directory',
  },
];

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

function normalizeMasjidName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const VOLUNTEER_EVENTS = [
  {
    slug: 'bersih-sungai-green-islam',
    title: 'Aksi Bersih Sungai & Penanaman 500 Bibit Pohon',
    category: 'Lingkungan',
    location: 'DAS Ciliwung / Serentak 5 Kota',
    schedule: 'Sabtu, 27 Desember 2026 · 07:00 WIB',
    quota: 150,
    partner: 'Komunitas Green Islam Nusantara',
    summary: 'Kolaborasi pemuda & mahasiswa membersihkan aliran sungai serta menanam pohon peneduh.',
  },
  {
    slug: 'relawan-literasi-digital-remaja',
    title: 'Relawan Edukasi Tabayyun & Anti-Hoaks Sekolah',
    category: 'Pendidikan',
    location: 'Hybrid (Sekolah Mitra & Online)',
    schedule: 'Ahad, 4 Januari 2027 · 09:00 WIB',
    quota: 80,
    partner: 'SIRAJ Digital Ethics Chapter',
    summary: 'Mengajarkan literasi verifikasi berita dan etika berkomunikasi santun kepada pelajar SMA.',
  },
  {
    slug: 'dapur-umum-kemanusiaan',
    title: 'Tim Logistik & Dapur Umum Tanggap Bencana',
    category: 'Kemanusiaan',
    location: 'Posko Siaga Bencana Nasional',
    schedule: 'Siaga Terjadwal · Sertifikasi Relawan',
    quota: 100,
    partner: 'Mitra Kemanusiaan SIRAJ',
    summary: 'Pelatihan manajemen logistik halal dan penyaluran bantuan darurat yang akuntabel.',
  },
];

export interface IndonesianRegion {
  code: string;
  name: string;
  type?: 'kota' | 'kabupaten';
}

export interface GeocodedPlace {
  label: string;
  lat: number;
  lon: number;
  displayName: string;
}

@Injectable()
export class CommunityService {
  private readonly osmCache = new Map<string, { expiresAt: number; items: MasjidItem[] }>();
  private provincesCache: { expiresAt: number; items: IndonesianRegion[] } | null = null;
  private readonly regenciesCache = new Map<string, { expiresAt: number; items: IndonesianRegion[] }>();
  private readonly geocodeCache = new Map<string, { expiresAt: number; items: GeocodedPlace[] }>();

  constructor(
    @InjectModel(VolunteerRegistration.name)
    private readonly volunteerModel: Model<VolunteerRegistrationDocument>,
    private readonly auditService: AuditService,
  ) {}

  // === Indonesian Regions (38 Provinsi & 514 Kota/Kabupaten) ===
  private formatRegionTitle(raw: string): string {
    return raw
      .trim()
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\bDki\b/g, 'DKI')
      .replace(/\bDi\b/g, 'DI')
      .replace(/\bAdm\./g, 'Adm.');
  }

  async listProvinces(): Promise<IndonesianRegion[]> {
    if (this.provincesCache && this.provincesCache.expiresAt > Date.now()) {
      return this.provincesCache.items;
    }
    try {
      const res = await fetch('https://wilayah.id/api/provinces.json', {
        signal: AbortSignal.timeout(5500),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<{ code: string; name: string }> };
        const items = (json.data ?? [])
          .map((p) => ({ code: String(p.code), name: p.name.trim() }))
          .sort((a, b) => a.name.localeCompare(b.name, 'id'));
        if (items.length > 0) {
          this.provincesCache = { expiresAt: Date.now() + 24 * 3600_000, items };
          return items;
        }
      }
    } catch {
      // Fallback to emsifa
    }

    const res2 = await fetch('https://www.emsifa.com/api-wilayah-indonesia/api/provinces.json', {
      signal: AbortSignal.timeout(5500),
    });
    if (!res2.ok) return [];
    const data2 = (await res2.json()) as Array<{ id: string; name: string }>;
    const items = data2
      .map((p) => ({ code: String(p.id), name: this.formatRegionTitle(p.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (items.length > 0) {
      this.provincesCache = { expiresAt: Date.now() + 24 * 3600_000, items };
    }
    return items;
  }

  async listRegencies(provinceCode: string): Promise<IndonesianRegion[]> {
    const cleanCode = String(provinceCode || '').replace(/[^\d]/g, '').slice(0, 4);
    if (!cleanCode) return [];
    const cached = this.regenciesCache.get(cleanCode);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const mapItems = (raw: Array<{ code?: string; id?: string; name: string }>): IndonesianRegion[] =>
      raw
        .map((r) => {
          const pretty = this.formatRegionTitle(r.name).replace(/^Kab\.\s+/i, 'Kabupaten ');
          const isKota = /^kota\b/i.test(pretty);
          return {
            code: String(r.code ?? r.id ?? ''),
            name: pretty,
            type: isKota ? ('kota' as const) : ('kabupaten' as const),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    try {
      const res = await fetch(`https://wilayah.id/api/regencies/${cleanCode}.json`, {
        signal: AbortSignal.timeout(5500),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<{ code: string; name: string }> };
        const items = mapItems(json.data ?? []);
        if (items.length > 0) {
          this.regenciesCache.set(cleanCode, { expiresAt: Date.now() + 24 * 3600_000, items });
          return items;
        }
      }
    } catch {
      // Fallback to emsifa
    }

    try {
      const res2 = await fetch(
        `https://www.emsifa.com/api-wilayah-indonesia/api/regencies/${cleanCode}.json`,
        { signal: AbortSignal.timeout(5500) },
      );
      if (!res2.ok) return [];
      const data2 = (await res2.json()) as Array<{ id: string; name: string }>;
      const items = mapItems(data2);
      if (items.length > 0) {
        this.regenciesCache.set(cleanCode, { expiresAt: Date.now() + 24 * 3600_000, items });
      }
      return items;
    } catch {
      return [];
    }
  }

  async geocodePlace(query: string): Promise<GeocodedPlace[]> {
    const q = (query || '').trim();
    if (q.length < 2) return [];
    const key = q.toLowerCase();
    const cached = this.geocodeCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=id&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'SIRAJ-Islamic-Ecosystem/1.1',
          'Accept-Language': 'id',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        name?: string;
        display_name: string;
      }>;
      const items: GeocodedPlace[] = data
        .map((d) => ({
          label: (d.name || d.display_name.split(',')[0] || q).trim(),
          lat: Number(d.lat),
          lon: Number(d.lon),
          displayName: d.display_name,
        }))
        .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lon));
      if (items.length > 0) {
        this.geocodeCache.set(key, { expiresAt: Date.now() + 24 * 3600_000, items });
        if (this.geocodeCache.size > 200) {
          const first = this.geocodeCache.keys().next().value;
          if (first) this.geocodeCache.delete(first);
        }
      }
      return items;
    } catch {
      return [];
    }
  }

  // === Smart Masjid ===
  listMasjids(search?: string) {
    const q = (search || '').trim().toLowerCase();
    return MASJID_DIRECTORY.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q) ||
        m.facilities.some((f) => f.toLowerCase().includes(q)),
    );
  }

  private async fetchOsmNearbyMasjids(
    lat: number,
    lon: number,
    radiusKm: number,
  ): Promise<MasjidItem[]> {
    const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)},${radiusKm}`;
    const cached = this.osmCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const radiusMeters = Math.round(radiusKm * 1000);
    const overpassQuery = `[out:json][timeout:6];nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lon});out center tags 100;`;

    const endpoints = [
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ];

    const parseOverpassElements = (
      elements: Array<{
        type: string;
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>,
    ): MasjidItem[] => {
      const parsed: MasjidItem[] = [];
      for (const el of elements) {
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        const tags = el.tags ?? {};
        const rawName = (tags.name || tags['name:id'] || '').trim();
        if (!rawName || typeof elLat !== 'number' || typeof elLon !== 'number') continue;

        const addrParts = [
          tags['addr:street']
            ? `${tags['addr:street']}${tags['addr:housenumber'] ? ` No.${tags['addr:housenumber']}` : ''}`
            : '',
          tags['addr:suburb'] || tags['addr:village'] || '',
          tags['addr:district'] || tags['addr:subdistrict'] || '',
        ].filter(Boolean);
        const city =
          tags['addr:city'] ||
          tags['addr:town'] ||
          tags['addr:county'] ||
          tags['addr:subdistrict'] ||
          'Sekitar Lokasi';
        const facilities: string[] = [];
        if (tags.wheelchair === 'yes') facilities.push('Ramah Disabilitas');
        if (tags.air_conditioning === 'yes') facilities.push('Ber-AC');
        if (tags.parking && tags.parking !== 'no') facilities.push('Area Parkir');
        if (tags.capacity && /^\d+$/.test(tags.capacity)) {
          facilities.push(`Kapasitas ±${Number(tags.capacity).toLocaleString('id-ID')}`);
        }
        if (facilities.length === 0) facilities.push('Salat 5 Waktu');

        parsed.push({
          slug: `osm-${el.type}-${el.id}`,
          name: rawName,
          city,
          address:
            addrParts.length > 0
              ? addrParts.join(', ')
              : `Koordinat ${elLat.toFixed(5)}, ${elLon.toFixed(5)}`,
          lat: elLat,
          lon: elLon,
          facilities,
          imamSchedule: 'Jadwal rawatib setempat (konfirmasi takmir)',
          source: 'openstreetmap',
          distanceKm: haversineDistanceKm(lat, lon, elLat, elLon),
        });
      }
      // Prefer specific mosque names when there are enough named results
      const specific = parsed.filter((m) => m.name.toLowerCase() !== 'masjid');
      return specific.length >= 5 ? specific : parsed;
    };

    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'User-Agent': 'SIRAJ-Islamic-Ecosystem/1.1',
          },
          body: `data=${encodeURIComponent(overpassQuery)}`,
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) continue;

        const json = (await res.json()) as {
          elements?: Array<{
            type: string;
            id: number;
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags?: Record<string, string>;
          }>;
        };

        const parsed = parseOverpassElements(json.elements ?? []);
        if (parsed.length > 0) {
          this.osmCache.set(cacheKey, {
            expiresAt: Date.now() + 5 * 60_000,
            items: parsed,
          });
          if (this.osmCache.size > 100) {
            const firstKey = this.osmCache.keys().next().value;
            if (firstKey) this.osmCache.delete(firstKey);
          }
          return parsed;
        }
      } catch {
        // Try next mirror
      }
    }

    // Secondary live fallback: query Photon for masjid + islamic center + mushola in parallel
    try {
      const photonQueries = [
        `https://photon.komoot.io/api/?q=masjid&lat=${lat}&lon=${lon}&limit=50`,
        `https://photon.komoot.io/api/?q=islamic%20center&lat=${lat}&lon=${lon}&limit=15`,
        `https://photon.komoot.io/api/?q=mushola&lat=${lat}&lon=${lon}&limit=20`,
      ];
      const settled = await Promise.allSettled(
        photonQueries.map((u) =>
          fetch(u, {
            headers: { 'User-Agent': 'SIRAJ-Islamic-Ecosystem/1.1' },
            signal: AbortSignal.timeout(6500),
          }).then((r) => (r.ok ? r.json() : null)),
        ),
      );
      const seenKeys = new Set<string>();
      const items: MasjidItem[] = [];
      for (const s of settled) {
        if (s.status !== 'fulfilled' || !s.value) continue;
        const pJson = s.value as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: Record<string, unknown>;
          }>;
        };
        for (const f of pJson.features ?? []) {
          const coords = f.geometry?.coordinates;
          const props = f.properties ?? {};
          if (!coords || coords.length < 2) continue;
          const [elLon, elLat] = coords;
          const name = String(props.name || '').trim();
          if (!name || !Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;
          if (name.toLowerCase() === 'masjid' || name.toLowerCase() === 'mushola') continue;
          const dist = haversineDistanceKm(lat, lon, elLat, elLon);
          if (dist > radiusKm * 1.5) continue;
          const key = `${normalizeMasjidName(name)}:${elLat.toFixed(3)}:${elLon.toFixed(3)}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          const addr = [props.street, props.district, props.locality]
            .filter(Boolean)
            .map(String)
            .join(', ');
          items.push({
            slug: `osm-photon-${String(props.osm_id || `${elLat}-${elLon}`)}`,
            name,
            city: String(props.city || props.county || props.state || 'Sekitar Lokasi'),
            address: addr || `Koordinat ${elLat.toFixed(5)}, ${elLon.toFixed(5)}`,
            lat: elLat,
            lon: elLon,
            facilities: [name.toLowerCase().includes('islamic') ? 'Islamic Center' : 'Salat 5 Waktu'],
            imamSchedule: 'Jadwal rawatib setempat (konfirmasi takmir)',
            source: 'openstreetmap',
            distanceKm: dist,
          });
        }
      }
      if (items.length > 0) {
        this.osmCache.set(cacheKey, {
          expiresAt: Date.now() + 5 * 60_000,
          items,
        });
        return items;
      }
    } catch {
      // Fall back to curated directory
    }
    return [];
  }

  async findNearbyMasjids(params: {
    lat: number;
    lon: number;
    radiusKm?: number;
    search?: string;
  }) {
    const safeLat = Math.max(-90, Math.min(90, params.lat));
    const safeLon = Math.max(-180, Math.min(180, params.lon));
    const safeRadiusKm = Math.max(1, Math.min(50, params.radiusKm ?? 5));
    const q = (params.search || '').trim().toLowerCase();

    const curatedWithDistance: MasjidItem[] = MASJID_DIRECTORY.map((m) => ({
      ...m,
      distanceKm: haversineDistanceKm(safeLat, safeLon, m.lat, m.lon),
    }));

    const osmItems = await this.fetchOsmNearbyMasjids(safeLat, safeLon, safeRadiusKm);

    // If user typed a specific search query, also query Nominatim directly so landmarks outside top-50 are found
    let namedSearchItems: MasjidItem[] = [];
    if (q.length >= 3) {
      const places = await this.geocodePlace(`Masjid ${params.search!.trim()}`);
      namedSearchItems = places
        .filter(
          (p) =>
            /masjid|mushola|musala|islamic|surau|langgar/i.test(p.label) &&
            !['masjid', 'mushola', 'musala'].includes(p.label.trim().toLowerCase()),
        )
        .map((p, idx) => ({
          slug: `osm-search-${idx}-${p.lat.toFixed(4)}-${p.lon.toFixed(4)}`,
          name: p.label,
          city: p.displayName.split(',').slice(-4, -3)[0]?.trim() || 'Indonesia',
          address: p.displayName,
          lat: p.lat,
          lon: p.lon,
          facilities: ['Salat 5 Waktu'],
          imamSchedule: 'Jadwal rawatib setempat (konfirmasi takmir)',
          source: 'openstreetmap' as const,
          distanceKm: haversineDistanceKm(safeLat, safeLon, p.lat, p.lon),
        }));
    }

    // Deduplicate: keep curated entry when name matches closely within 0.5 km
    const merged: MasjidItem[] = [...curatedWithDistance];
    for (const osm of [...osmItems, ...namedSearchItems]) {
      const osmKey = normalizeMasjidName(osm.name);
      const isDup = merged.some(
        (existing) =>
          normalizeMasjidName(existing.name) === osmKey &&
          haversineDistanceKm(existing.lat, existing.lon, osm.lat, osm.lon) < 0.5,
      );
      if (!isDup) merged.push(osm);
    }

    const filtered = merged
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.city.toLowerCase().includes(q) ||
          m.address.toLowerCase().includes(q) ||
          m.facilities.some((f) => f.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));

    const withinRadius = filtered.filter((m) => (m.distanceKm ?? 99999) <= safeRadiusKm);
    const items = (withinRadius.length >= 3 ? withinRadius : filtered).slice(0, 60);

    return {
      origin: { lat: safeLat, lon: safeLon, radiusKm: safeRadiusKm },
      source: osmItems.length > 0 ? 'openstreetmap+directory' : 'directory_fallback',
      liveCount: osmItems.length,
      withinRadiusCount: withinRadius.length,
      totalCount: items.length,
      items,
    };
  }

  getMasjidDetail(slug: string) {
    const found = MASJID_DIRECTORY.find((m) => m.slug === slug);
    if (!found) throw new NotFoundException('Masjid tidak ditemukan.');
    return found;
  }

  // === Smart Kalender Muslim ===
  getKalenderOverview() {
    const now = new Date();
    const gregorian = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);

    let hijri = 'Kalender Hijriah';
    try {
      hijri = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      // Fallback
    }

    const dayOfWeek = now.getDay(); // 1=Mon, 4=Thu
    const sunnahToday =
      dayOfWeek === 1
        ? 'Hari ini Senin — dianjurkan Puasa Sunah Senin.'
        : dayOfWeek === 4
          ? 'Hari ini Kamis — dianjurkan Puasa Sunah Kamis.'
          : 'Amalan harian: Dzikir pagi/petang, tilawah, dan persiapan puasa Senin-Kamis / Ayyamul Bidh.';

    return {
      todayGregorian: gregorian,
      todayHijri: hijri,
      methodTransparency: 'Hisab Ummul Qura / Kriteria MABIMS Kemenag RI (Penetapan resmi mengikuti Sidang Isbat)',
      sunnahToday,
      upcomingEvents: [
        { name: 'Puasa Sunah Ayyamul Bidh', hijriLabel: '13–15 Setiap Bulan Hijriah', type: 'puasa_sunah' },
        { name: 'Isra Mi’raj Nabi Muhammad SAW', hijriLabel: '27 Rajab 1448 H', type: 'hari_besar' },
        { name: 'Awal Bulan Suci Ramadan 1448 H', hijriLabel: '1 Ramadan 1448 H', type: 'ramadan' },
        { name: 'Nuzulul Qur’an', hijriLabel: '17 Ramadan 1448 H', type: 'ramadan' },
        { name: 'Hari Raya Idulfitri 1448 H', hijriLabel: '1 Syawal 1448 H', type: 'hari_besar' },
        { name: 'Puasa Arafah & Iduladha 1448 H', hijriLabel: '9–10 Dzulhijjah 1448 H', type: 'hari_besar' },
      ],
    };
  }

  // === Smart Volunteer ===
  listVolunteerEvents() {
    return VOLUNTEER_EVENTS;
  }

  async registerVolunteer(
    userId: string,
    userRole: string,
    eventSlug: string,
    rolePreference = 'Relawan Lapangan',
  ) {
    const ev = VOLUNTEER_EVENTS.find((e) => e.slug === eventSlug);
    if (!ev) throw new NotFoundException('Kegiatan relawan tidak ditemukan.');

    const certificateSerial = `SIRAJ-VOL-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    try {
      const saved = await this.volunteerModel.create({
        userId: new Types.ObjectId(userId),
        eventSlug: ev.slug,
        eventTitle: ev.title,
        rolePreference: rolePreference.trim() || 'Relawan Lapangan',
        certificateSerial,
        status: 'registered',
        registeredAtServer: new Date(),
      });

      await this.auditService.record({
        actorId: userId,
        actorRole: userRole,
        action: 'VOLUNTEER_REGISTERED',
        module: 'smart-volunteer',
        resourceType: 'VolunteerRegistration',
        resourceId: saved._id.toString(),
        after: { eventSlug: ev.slug, certificateSerial },
        status: 'success',
      });

      return {
        id: saved._id.toString(),
        eventSlug: saved.eventSlug,
        eventTitle: saved.eventTitle,
        rolePreference: saved.rolePreference,
        certificateSerial: saved.certificateSerial,
        status: saved.status,
        registeredAtServer: saved.registeredAtServer,
      };
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException('Anda sudah terdaftar pada kegiatan relawan ini.');
      }
      throw err;
    }
  }

  async listMyVolunteerRegistrations(userId: string) {
    const docs = await this.volunteerModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ registeredAtServer: -1 })
      .lean()
      .exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      eventSlug: d.eventSlug,
      eventTitle: d.eventTitle,
      rolePreference: d.rolePreference,
      certificateSerial: d.certificateSerial,
      status: d.status,
      registeredAtServer: d.registeredAtServer,
    }));
  }
}
