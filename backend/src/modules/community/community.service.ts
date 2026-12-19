import * as crypto from 'crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VolunteerRegistration,
  VolunteerRegistrationDocument,
} from './schemas/volunteer-registration.schema';
import { AuditService } from '../audit/audit.service';

const MASJID_DIRECTORY = [
  {
    slug: 'masjid-istiqlal-jakarta',
    name: 'Masjid Istiqlal',
    city: 'Jakarta Pusat',
    address: 'Jl. Taman Wijaya Kusuma, Pasar Baru, Jakarta Pusat',
    facilities: ['Ramah Disabilitas', 'Perpustakaan Islam', 'Area Parkir Luas', 'Ruang Kajian', 'Klinik'],
    imamSchedule: 'Imam Rawatib Harian & Imam Besar Terjadwal',
    kajianSchedule: [
      { day: 'Sabtu 09:00 WIB', topic: 'Kajian Tafsir & Moderasi Beragama', speaker: 'Tim Ulama Istiqlal' },
      { day: 'Ahad 06:00 WIB', topic: 'Kuliah Subuh & Fikih Muamalah', speaker: 'Dr. H. Ahmad Fauzi' },
    ],
    announcement: 'Pendaftaran peserta itikaf & bakti sosial bersih lingkungan dibuka setiap akhir pekan.',
  },
  {
    slug: 'masjid-salman-itb-bandung',
    name: 'Masjid Salman ITB',
    city: 'Bandung',
    address: 'Jl. Ganesa No.7, Lb. Siliwangi, Coblong, Kota Bandung',
    facilities: ['Kantin Halal Terverifikasi', 'Co-working Mahasiswa', 'Perpustakaan', 'Area Ramah Anak'],
    imamSchedule: 'Imam Muda & Qari Terjadwal',
    kajianSchedule: [
      { day: 'Rabu 16:00 WIB', topic: 'Teknologi, AI & Etika Digital Islam', speaker: 'Forum Cendekiawan Salman' },
      { day: 'Jumat 13:00 WIB', topic: 'Kajian Green Islam & Ekoteologi', speaker: 'Tim Rumah Amal' },
    ],
    announcement: 'Program pembinaan mahasiswa & layanan konsultasi zakat aktif setiap Senin–Jumat.',
  },
  {
    slug: 'masjid-jogokariyan-yogyakarta',
    name: 'Masjid Jogokariyan',
    city: 'Yogyakarta',
    address: 'Jl. Jogokaryan No.36, Mantrijeron, Kota Yogyakarta',
    facilities: ['Saldo Kas Transparan', 'Penginapan Musafir', 'Klinik Jamaah', 'Air Minum Gratis'],
    imamSchedule: 'Imam Rawatib 5 Waktu',
    kajianSchedule: [
      { day: 'Kamis Ba’da Maghrib', topic: 'Manajemen Masjid Transparan & Pemberdayaan Umat', speaker: 'Takmir Masjid Jogokariyan' },
    ],
    announcement: 'Laporan keuangan masjid diumumkan secara terbuka setiap pekan.',
  },
];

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

@Injectable()
export class CommunityService {
  constructor(
    @InjectModel(VolunteerRegistration.name)
    private readonly volunteerModel: Model<VolunteerRegistrationDocument>,
    private readonly auditService: AuditService,
  ) {}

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
