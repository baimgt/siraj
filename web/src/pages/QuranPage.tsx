import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Calculator, Search, Sparkles } from 'lucide-react';
import { ALL_114_SURAHS, SurahMeta } from '../data/quranSurahs';
import { fetchSurahDetailFast, SurahDetailAyah, webApi } from '../services/api';

export const QuranPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'Makkiyah' | 'Madaniyah'>('all');
  const [selected, setSelected] = useState<SurahMeta | null>(null);
  const [ayahs, setAyahs] = useState<SurahDetailAyah[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fontSize, setFontSize] = useState(28);

  const [targetDays, setTargetDays] = useState(30);
  const [khatamPlan, setKhatamPlan] = useState<{ pagesPerDay: number; pagesPerPrayer: number; recommendation: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_114_SURAHS.filter((s) => {
      if (filter !== 'all' && s.revelation !== filter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.meaning.toLowerCase().includes(q) ||
        String(s.number) === q
      );
    });
  }, [search, filter]);

  const openSurah = async (surah: SurahMeta) => {
    setSelected(surah);
    setAyahs([]);
    setError('');
    setLoading(true);
    try {
      const detail = await fetchSurahDetailFast(surah.number);
      setAyahs(detail.ayahs);
    } catch {
      setError('Gagal memuat ayat saat ini. Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const calcKhatam = async () => {
    try {
      const res = await webApi.calculateKhatam(targetDays, 0);
      setKhatamPlan(res.data);
    } catch {
      const ppd = Math.ceil(604 / Math.max(1, targetDays));
      setKhatamPlan({
        pagesPerDay: ppd,
        pagesPerPrayer: Math.ceil(ppd / 5),
        recommendation: `Target khatam ${targetDays} hari: baca sekitar ${ppd} halaman/hari (~${Math.ceil(ppd / 5)} halaman setiap selesai salat fardu).`,
      });
    }
  };

  if (selected) {
    return (
      <div className="app-container" style={{ marginTop: 22, paddingBottom: 48 }}>
        <div className="card" style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>
              <ArrowLeft size={14} /> Daftar 114 Surah
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                Ukuran Arab: {fontSize}px
                <input
                  type="range"
                  min={20}
                  max={42}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  style={{ marginLeft: 8, verticalAlign: 'middle' }}
                />
              </label>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() =>
                  navigate(
                    `/ai?mode=quran&q=${encodeURIComponent(
                      `Jelaskan ringkasan dan hikmah Surah ${selected.name} (${selected.number})`,
                    )}`,
                  )
                }
              >
                <Sparkles size={13} /> Tanya AI Surah Ini
              </button>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: 20 }}>
            <span className="badge badge-emerald">
              Surah ke-{selected.number} · {selected.revelation} · {selected.ayahCount} Ayat · Juz {selected.juz}
            </span>
            <div className="arabic" style={{ fontSize: 40, color: 'var(--primary)', marginTop: 6 }}>
              {selected.arabicName}
            </div>
            <h1 style={{ margin: '4px 0', fontSize: 28 }}>{selected.name}</h1>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>{selected.meaning}</p>
          </div>
        </div>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <span className="typing-dots">
              <span />
              <span />
              <span />
            </span>
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5, marginTop: 12 }}>
              Memuat ayat Surah {selected.name}...
            </p>
          </div>
        ) : error ? (
          <div className="card" style={{ textAlign: 'center', padding: 36 }}>
            <p style={{ color: 'var(--danger)', fontWeight: 700 }}>{error}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void openSurah(selected)}>
              Coba Lagi
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {ayahs.map((a) => (
              <article key={a.number} className="card animate-fade-up">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="badge badge-gold">Ayat {a.number}</span>
                </div>
                <div className="arabic" style={{ fontSize, color: 'var(--text)', marginBottom: 14 }}>
                  {a.arabic}
                </div>
                <div style={{ fontSize: 13.5, fontStyle: 'italic', color: 'var(--primary)', marginBottom: 6 }}>
                  {a.transliteration}
                </div>
                <div style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
                  {a.translationId}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="app-container" style={{ marginTop: 22, paddingBottom: 48 }}>
      <div className="section-header">
        <div>
          <h1 className="section-title" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={26} color="var(--primary)" />
            Al-Qur’an Digital 114 Surah
          </h1>
          <p className="section-sub">30 Juz · Arab Utsmani, Latin &amp; Terjemahan Standar Kemenag RI.</p>
        </div>
      </div>

      {/* Khatam Planner */}
      <div className="card" style={{ marginBottom: 20, background: 'var(--bg-soft)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="badge badge-emerald" style={{ padding: 9, borderRadius: 12 }}>
              <Calculator size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Kalkulator Target Khatam</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Hitung target baca harian dari 604 halaman mushaf.</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="number"
              className="input"
              min={1}
              max={365}
              value={targetDays}
              onChange={(e) => setTargetDays(Number(e.target.value) || 30)}
              style={{ width: 92 }}
            />
            <span style={{ fontSize: 13, fontWeight: 700 }}>hari</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void calcKhatam()}>
              Hitung Target
            </button>
          </div>
        </div>
        {khatamPlan ? (
          <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 13.5 }}>
            <strong>{khatamPlan.pagesPerDay} halaman/hari</strong> (~{khatamPlan.pagesPerPrayer} halaman per salat fardu) — {khatamPlan.recommendation}
          </div>
        ) : null}
      </div>

      {/* Search & Filter */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
          <input
            className="input"
            style={{ paddingLeft: 38 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama surah, arti, atau nomor (mis. Al-Kahf, 36)..."
          />
        </div>
        {(['all', 'Makkiyah', 'Madaniyah'] as const).map((f) => (
          <button
            key={f}
            type="button"
            className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'Semua (114)' : f}
          </button>
        ))}
      </div>

      <div className="grid-3">
        {filtered.map((s) => (
          <button
            key={s.number}
            type="button"
            className="card card-interactive"
            onClick={() => void openSurah(s)}
            style={{ textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  fontWeight: 800,
                  fontSize: 13.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {s.number}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{s.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {s.meaning} · {s.ayahCount} ayat · {s.revelation}
                </div>
              </div>
            </div>
            <div className="arabic" style={{ fontSize: 21, color: 'var(--primary)', fontWeight: 700 }}>
              {s.arabicName}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
