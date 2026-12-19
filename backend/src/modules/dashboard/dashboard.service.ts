import { Injectable } from '@nestjs/common';
import { SIRAJ_MODULES_CATALOG } from '../../common/constants/modules.catalog';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class DashboardService {
  constructor(private readonly auditService: AuditService) {}

  getHomeSummary(user?: { name?: string; role?: string } | null) {
    const now = new Date();
    const hour = now.getHours();

    let timeGreeting = 'Selamat Malam';
    if (hour >= 4 && hour < 11) timeGreeting = 'Selamat Pagi';
    else if (hour >= 11 && hour < 15) timeGreeting = 'Selamat Siang';
    else if (hour >= 15 && hour < 18) timeGreeting = 'Selamat Sore';

    const gregorianDate = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);

    let hijriDate = '';
    try {
      hijriDate = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      hijriDate = 'Kalender Hijriah';
    }

    const shortcuts = SIRAJ_MODULES_CATALOG.filter((m) => m.tier === 'core')
      .slice(0, 8)
      .map((m) => ({
        slug: m.slug,
        shortTitle: m.shortTitle,
        name: m.name,
        category: m.category,
        icon: m.icon,
        status: m.status,
      }));

    return {
      greeting: {
        salam: 'Assalamu’alaikum Warahmatullahi Wabarakatuh',
        timeGreeting,
        displayName: user?.name || 'Tamu SIRAJ',
      },
      dates: {
        gregorian: gregorianDate,
        hijri: hijriDate,
        serverTimestamp: now.toISOString(),
      },
      prayerSchedule: {
        city: 'Jakarta, Indonesia',
        method: 'Kemenag RI (20° / 18°)',
        times: [
          { key: 'subuh', label: 'Subuh', time: '04:22' },
          { key: 'terbit', label: 'Terbit', time: '05:40' },
          { key: 'dzuhur', label: 'Dzuhur', time: '11:54' },
          { key: 'ashar', label: 'Ashar', time: '15:18' },
          { key: 'maghrib', label: 'Maghrib', time: '18:04' },
          { key: 'isya', label: 'Isya', time: '19:19' },
        ],
      },
      shortcuts,
      dailyTargets: [
        { id: 'ibadah', label: 'Salat 5 Waktu', progress: 0, target: 5, unit: 'waktu' },
        { id: 'quran', label: 'Tilawah Al-Qur’an', progress: 0, target: 4, unit: 'halaman' },
        { id: 'muhasabah', label: 'Refleksi Muhasabah', progress: 0, target: 1, unit: 'jurnal' },
      ],
      dailyChallenge: {
        title: 'Tabayyun Sebelum Berbagi',
        moduleSlug: 'smart-tabayyun',
        summary: 'Verifikasi sumber berita sebelum meneruskannya di grup keluarga dan media sosial.',
        pointsReward: 25,
      },
      featuredCampaign: {
        title: 'Air Bersih & Penghijauan Masjid Nusantara',
        moduleSlug: 'smart-sedekah',
        partner: 'Mitra Filantropi Terverifikasi SIRAJ',
        collectedIdr: 42500000,
        targetIdr: 100000000,
        verifiedAuditBadge: true,
      },
      featuredArticle: {
        title: 'Prinsip Amanah & Transparansi Keuangan dalam Ekonomi Islam',
        category: 'Islamic Finance',
        reviewerStatus: 'Ditinjau Content Reviewer',
        readMinutes: 4,
      },
    };
  }

  async getUserActivity(
    userId: string,
    params: { page?: number; limit?: number; module?: string; from?: string; to?: string },
  ) {
    return this.auditService.findUserActivity(userId, params);
  }
}
