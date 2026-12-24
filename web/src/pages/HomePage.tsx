import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Clock,
  Heart,
  MapPin,
  RefreshCw,
  Scale,
  Sparkles,
} from 'lucide-react';
import { GeometricOrnament } from '../components/RubElHizb';
import { RegionCityPicker } from '../components/RegionCityPicker';
import { DAILY_HIKMAH, ECOSYSTEM_MODULES, INDONESIAN_CITIES } from '../data/sirajData';
import { fetchPrayerTimesByCoords, PrayerScheduleData, webApi } from '../services/api';

const MOODS = [
  { label: 'Tenang', prompt: 'Berikan doa syukur dan tips menjaga ketenangan hati hari ini.' },
  { label: 'Bersyukur', prompt: 'Buatkan refleksi syukur Islami singkat untuk hari ini.' },
  { label: 'Gelisah', prompt: 'Kunci ketenangan hati dan doa saat sedang gelisah.' },
  { label: 'Lelah', prompt: 'Motivasi Islami lembut untuk orang yang sedang lelah berjuang.' },
  { label: 'Semangat', prompt: 'Doa sebelum belajar dan bekerja agar hari ini penuh berkah.' },
];

const DEFAULT_PRAYER: PrayerScheduleData = {
  city: 'Jakarta',
  hijriDate: 'Kalender Hijriah',
  times: [
    { key: 'subuh', label: 'Subuh', time: '04:22' },
    { key: 'terbit', label: 'Terbit', time: '05:40' },
    { key: 'dzuhur', label: 'Dzuhur', time: '11:54' },
    { key: 'ashar', label: 'Ashar', time: '15:18' },
    { key: 'maghrib', label: 'Maghrib', time: '18:04' },
    { key: 'isya', label: 'Isya', time: '19:19' },
  ],
};

function getNextPrayer(times: PrayerScheduleData['times'], now: Date) {
  const cur = now.getHours() * 60 + now.getMinutes();
  for (const t of times) {
    if (t.key === 'terbit') continue;
    const [h, m] = t.time.split(':').map(Number);
    const target = h * 60 + m;
    if (target > cur) {
      const diff = target - cur;
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return { key: t.key, label: t.label, time: t.time, countdown: hrs > 0 ? `${hrs} jam ${mins} mnt lagi` : `${mins} mnt lagi` };
    }
  }
  return { key: 'subuh', label: 'Subuh', time: times[0]?.time || '04:22', countdown: 'Besok pagi' };
}

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [cityName, setCityName] = useState('Jakarta');
  const [cityCoords, setCityCoords] = useState<{ lat: number; lon: number }>({
    lat: INDONESIAN_CITIES[0].lat,
    lon: INDONESIAN_CITIES[0].lon,
  });
  const [prayer, setPrayer] = useState<PrayerScheduleData>(DEFAULT_PRAYER);
  const [hikmahIdx, setHikmahIdx] = useState(0);
  const [campaigns, setCampaigns] = useState<
    Array<{
      slug: string;
      title: string;
      partnerOrganization: string;
      collectedAmountIdr: number;
      targetAmountIdr: number;
      donorsCount?: number;
      progressPercent: number;
    }>
  >([]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetchPrayerTimesByCoords(cityCoords.lat, cityCoords.lon, cityName)
      .then(setPrayer)
      .catch(() => setPrayer((prev) => ({ ...prev, city: cityName })));
  }, [cityCoords, cityName]);

  useEffect(() => {
    webApi
      .getCampaigns()
      .then((res) => setCampaigns(res.data.slice(0, 3)))
      .catch(() => setCampaigns([]));
  }, []);

  const nextPrayer = useMemo(() => getNextPrayer(prayer.times, now), [prayer.times, now]);
  const clockStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const gregorianStr = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const hikmah = DAILY_HIKMAH[hikmahIdx];

  return (
    <div className="app-container" style={{ paddingBottom: 24 }}>
      {/* Hero Banner */}
      <section className="hero animate-fade-up">
        <GeometricOrnament size={360} className="hero-ornament spin-slow" />
        <div className="hero-grid">
          <div>
            <div className="hero-chip">
              <Sparkles size={13} />
              Smart Islamic Digital Ecosystem
            </div>
            <h1>Ekosistem Islami Modern, Cerdas &amp; Terpercaya</h1>
            <p>
              Al-Qur’an 114 Surah, jadwal salat akurat Kemenag RI, kalkulator Zakat &amp; Faraidh,
              sedekah QRIS transparan, serta <strong>SIRAJ AI</strong> yang dikembangkan oleh{' '}
              <strong style={{ color: '#f8e4a3' }}>Ibrahim Abdullah</strong>.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
              <Link to="/ai" className="btn btn-gold">
                <Sparkles size={16} />
                Mulai Chat SIRAJ AI
                <ArrowRight size={15} />
              </Link>
              <Link
                to="/quran"
                className="btn"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.28)',
                }}
              >
                <BookOpen size={16} />
                Baca Al-Qur’an
              </Link>
            </div>
          </div>

          {/* Glassmorphic Live Prayer Times Card */}
          <div className="prayer-glass">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, color: '#f2d06b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} /> Jadwal Salat Kemenag RI
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 2, letterSpacing: '-0.02em' }}>
                  {clockStr}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.82)' }}>
                  {gregorianStr} · {prayer.hijriDate}
                </div>
              </div>
              <RegionCityPicker
                valueLabel={cityName}
                variant="hero"
                onSelect={(loc) => {
                  setCityName(loc.label);
                  setCityCoords({ lat: loc.lat, lon: loc.lon });
                }}
              />
            </div>

            <div
              style={{
                marginTop: 12,
                padding: '7px 12px',
                borderRadius: 999,
                background: 'rgba(242,208,107,0.18)',
                color: '#f8e4a3',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Clock size={13} />
              Berikutnya: {nextPrayer.label} ({nextPrayer.time}) · {nextPrayer.countdown}
            </div>

            <div className="prayer-grid">
              {prayer.times.map((t) => (
                <div key={t.key} className={`prayer-slot${t.key === nextPrayer.key ? ' active' : ''}`}>
                  <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>{t.label}</div>
                  <div style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{t.time}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Mood Check-in + Daily Hikmah */}
      <section className="grid-2" style={{ marginTop: 26 }}>
        <div className="card animate-fade-up">
          <div className="badge badge-emerald" style={{ marginBottom: 10 }}>
            <Sparkles size={12} /> Cek Suasana Hati Interaktif
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>Bagaimana perasaan Anda hari ini?</h2>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Pilih perasaan Anda dan biarkan <strong>SIRAJ AI</strong> menyapa dengan doa, ayat, dan refleksi yang menenangkan.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {MOODS.map((m) => (
              <button
                key={m.label}
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigate(`/ai?q=${encodeURIComponent(m.prompt)}`)}
                style={{ borderRadius: 999 }}
              >
                {m.label}
                <ArrowRight size={12} />
              </button>
            ))}
          </div>
        </div>

        <div className="card animate-fade-up" style={{ borderLeft: '4px solid var(--accent)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-gold">Hikmah Harian</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setHikmahIdx((i) => (i + 1) % DAILY_HIKMAH.length)}
            >
              <RefreshCw size={13} />
              Ganti ({hikmahIdx + 1}/{DAILY_HIKMAH.length})
            </button>
          </div>
          <div className="arabic" style={{ fontSize: 26, color: 'var(--primary)', marginTop: 10, fontWeight: 700 }}>
            {hikmah.arabic}
          </div>
          <p style={{ margin: '6px 0 12px', fontSize: 14.5, fontStyle: 'italic' }}>
            “{hikmah.translation}”
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
              {hikmah.ref}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate(`/ai?mode=quran&q=${encodeURIComponent(hikmah.prompt)}`)}
            >
              <Sparkles size={13} /> Tanya AI
            </button>
          </div>
        </div>
      </section>

      {/* Featured Quick Launchers */}
      <section style={{ marginTop: 36 }}>
        <div className="section-header">
          <div>
            <h2 className="section-title">Layanan Unggulan</h2>
            <p className="section-sub">Akses instan ke fitur paling sering dipakai dari desktop maupun ponsel.</p>
          </div>
          <Link to="/modules" className="btn btn-outline btn-sm">
            Lihat Semua Modul <ArrowRight size={13} />
          </Link>
        </div>

        <div className="grid-4">
          {[
            { title: 'SIRAJ AI Studio', desc: 'Tanya Islam, Al-Qur’an, Tabayyun & Akhlak.', to: '/ai', icon: Sparkles, cls: 'badge-gold' },
            { title: 'Al-Qur’an 114 Surah', desc: 'Teks Arab Utsmani, latin & terjemahan.', to: '/quran', icon: BookOpen, cls: 'badge-emerald' },
            { title: 'Zakat & Faraidh', desc: 'Kalkulator syariah server-authoritative.', to: '/modules/zakat', icon: Calculator, cls: 'badge-info' },
            { title: 'Sedekah QRIS', desc: 'Pilih kampanye, baca rincian & bayar transparan.', to: '/sedekah', icon: Heart, cls: 'badge-danger' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.title} to={item.to} className="card card-interactive">
                <div className={`badge ${item.cls}`} style={{ padding: 10, borderRadius: 14, marginBottom: 14 }}>
                  <Icon size={20} />
                </div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{item.title}</div>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {item.desc}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live Verified Campaigns */}
      {campaigns.length > 0 ? (
        <section style={{ marginTop: 36 }}>
          <div className="section-header">
            <div>
              <h2 className="section-title">Kampanye Sedekah Terverifikasi</h2>
              <p className="section-sub">Data live dari server SIRAJ dengan rekonsiliasi integritas otomatis.</p>
            </div>
            <Link to="/sedekah" className="btn btn-primary btn-sm">
              Lihat Semua Kampanye <Heart size={13} />
            </Link>
          </div>
          <div className="grid-3">
            {campaigns.map((c) => (
              <Link key={c.slug} to={`/sedekah/${c.slug}`} className="card card-interactive">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="badge badge-emerald">{c.partnerOrganization}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--accent)' }}>{c.progressPercent}%</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: 15.5 }}>{c.title}</div>
                <div className="progress-track" style={{ margin: '12px 0' }}>
                  <div className="progress-fill" style={{ width: `${c.progressPercent}%` }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                  <strong>Rp {c.collectedAmountIdr.toLocaleString('id-ID')}</strong>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {c.donorsCount ?? 0} donatur · Target Rp {c.targetAmountIdr.toLocaleString('id-ID')}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Ecosystem Stats Banner */}
      <section className="card" style={{ marginTop: 36, background: 'var(--bg-soft)', display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="badge badge-gold" style={{ marginBottom: 8 }}>
            <Scale size={12} /> Arsitektur Aman &amp; Transparan
          </span>
          <h3 style={{ margin: '0 0 4px', fontSize: 19 }}>
            {ECOSYSTEM_MODULES.length} Modul Terpadu dalam Satu Ekosistem
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Dilengkapi HMAC-SHA256 Audit Chaining, RBAC, MFA Admin, Dual Approval, dan AI Guardrails.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 26 }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>114</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Surah Lengkap</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent)' }}>20</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Modul Islami</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>24/7</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Audit Integritas</div>
          </div>
        </div>
      </section>
    </div>
  );
};
