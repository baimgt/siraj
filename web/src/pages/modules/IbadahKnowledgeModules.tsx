import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  BookMarked,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { ModulePageShell } from '../../components/ModulePageShell';
import { RegionCityPicker } from '../../components/RegionCityPicker';
import { ModulePageProps } from './EconomyModules';
import { INDONESIAN_CITIES } from '../../data/sirajData';
import { webApi, WebApiError } from '../../services/api';

/* ==============================
 * 6. SMART IBADAH (/modules/ibadah)
 * ============================== */
const WAJIB_ITEMS = [
  ['subuh', 'Salat Subuh'],
  ['dzuhur', 'Salat Dzuhur'],
  ['ashar', 'Salat Ashar'],
  ['maghrib', 'Salat Maghrib'],
  ['isya', 'Salat Isya'],
] as const;

const SUNAH_ITEMS = [
  ['tilawah', 'Tilawah Al-Qur’an'],
  ['dzikirPagiPetang', 'Dzikir Pagi & Petang'],
  ['sedekahHarian', 'Sedekah Harian'],
  ['puasaSunah', 'Puasa Sunah'],
] as const;

export const IbadahModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const navigate = useNavigate();
  const [guides, setGuides] = useState<Awaited<ReturnType<typeof webApi.getIbadahGuides>>['data']['items']>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [catFilter, setCatFilter] = useState('all');
  const [openGuideId, setOpenGuideId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const g = await webApi.getIbadahGuides();
    setGuides(g.data.items);
    if (session) {
      const c = await webApi.getIbadahChecklist();
      setChecklist(c.data.checklist || {});
    }
  }, [session]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const toggle = async (key: string) => {
    if (!session) {
      onRequireLogin('/modules/ibadah');
      return;
    }
    const nextVal = !checklist[key];
    setChecklist((prev) => ({ ...prev, [key]: nextVal }));
    try {
      const res = await webApi.updateIbadahChecklist({ [key]: nextVal });
      setChecklist(res.data.checklist);
      setMsg({ ok: true, text: 'Checklist ibadah harian tersimpan!' });
    } catch (e) {
      setChecklist((prev) => ({ ...prev, [key]: !nextVal }));
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal menyimpan checklist.' });
    }
  };

  const allItems = [...WAJIB_ITEMS, ...SUNAH_ITEMS];
  const doneCount = allItems.filter(([k]) => checklist[k]).length;
  const pct = Math.round((doneCount / allItems.length) * 100);
  const categories = useMemo(() => ['all', ...Array.from(new Set(guides.map((g) => g.category)))], [guides]);

  return (
    <ModulePageShell
      toolKey="ibadah"
      title="Smart Ibadah Tracker"
      category="Ibadah & Ilmu"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.95) 0%, rgba(5,150,105,0.9) 100%)"
      icon={Clock}
      heroStat={{
        label: 'Progres Ibadah Hari Ini',
        value: `${doneCount}/${allItems.length}`,
        sub: `${pct}% target harian tercapai`,
      }}
    >
      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Checklist Ibadah Harian</h2>
              <span className="badge badge-emerald">{pct}% Selesai</span>
            </div>
            <div className="progress-track" style={{ height: 11, marginBottom: 16 }}>
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
            {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 8, borderRadius: 10, width: '100%', marginBottom: 12 }}>{msg.text}</div> : null}

            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 8 }}>SALAT WAJIB (5 WAKTU)</div>
            <div className="grid-2" style={{ gap: 8, marginBottom: 16 }}>
              {WAJIB_ITEMS.map(([k, label]) => {
                const done = Boolean(checklist[k]);
                return (
                  <button key={k} type="button" className={`btn ${done ? 'btn-primary' : 'btn-outline'}`} style={{ justifyContent: 'flex-start' }} onClick={() => void toggle(k)}>
                    <CheckCircle2 size={16} /> {label}
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 8 }}>AMALAN SUNAH HARIAN</div>
            <div className="grid-2" style={{ gap: 8 }}>
              {SUNAH_ITEMS.map(([k, label]) => {
                const done = Boolean(checklist[k]);
                return (
                  <button key={k} type="button" className={`btn ${done ? 'btn-gold' : 'btn-outline'}`} style={{ justifyContent: 'flex-start' }} onClick={() => void toggle(k)}>
                    <CheckCircle2 size={16} /> {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {categories.map((c) => (
              <button key={c} type="button" className={`btn btn-sm ${catFilter === c ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCatFilter(c)}>
                {c === 'all' ? 'Semua Panduan' : c}
              </button>
            ))}
          </div>
          {guides
            .filter((g) => catFilter === 'all' || g.category === catFilter)
            .map((g) => {
              const isOpen = openGuideId === g.id || guides.length <= 3;
              return (
                <div key={g.id} className="card card-interactive" onClick={() => setOpenGuideId(isOpen ? null : g.id)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 16 }}>{g.title}</strong>
                    <span className="badge badge-gold">{g.category}</span>
                  </div>
                  <p style={{ margin: '6px 0', fontSize: 13, color: 'var(--text-secondary)' }}>{g.summary}</p>
                  {isOpen ? (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                      {g.arabic ? <div className="arabic" style={{ fontSize: 24, color: 'var(--primary)', marginBottom: 6 }}>{g.arabic}</div> : null}
                      {g.transliteration ? <div style={{ fontSize: 12.5, fontStyle: 'italic', color: 'var(--text-muted)', marginBottom: 8 }}>{g.transliteration}</div> : null}
                      <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
                        {g.steps.map((s, idx) => <li key={idx}>{s}</li>)}
                      </ol>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Rujukan: {g.sourceReference}</span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/ai?q=${encodeURIComponent(`Jelaskan lebih dalam panduan ${g.title}`)}`);
                          }}
                        >
                          <Sparkles size={12} /> Tanya AI
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
        </div>
      </div>
    </ModulePageShell>
  );
};

/* ==============================
 * 7. SMART HADITH (/modules/hadith)
 * ============================== */
export const HadithModulePage: React.FC<ModulePageProps> = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [grade, setGrade] = useState('all');
  const [items, setItems] = useState<Awaited<ReturnType<typeof webApi.getHadiths>>['data']['items']>([]);
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('siraj_saved_hadiths') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    webApi
      .getHadiths(q)
      .then((res) => setItems(res.data.items))
      .finally(() => setLoading(false));
  }, [q]);

  const filtered = items.filter((h) =>
    grade === 'all' ? true : grade === 'saved' ? saved.includes(h.id) : h.grade.toLowerCase().includes(grade.toLowerCase()),
  );

  const toggleSave = (id: string) => {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    setSaved(next);
    localStorage.setItem('siraj_saved_hadiths', JSON.stringify(next));
  };

  return (
    <ModulePageShell
      toolKey="hadith"
      title="Smart Hadith Library"
      category="Ibadah & Ilmu"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.96) 0%, rgba(15,118,110,0.9) 100%)"
      icon={BookMarked}
      heroStat={{
        label: 'Koleksi Hadis',
        value: `${items.length} Hadis`,
        sub: `${saved.length} bookmark tersimpan di perangkat`,
      }}
    >
      <div className="card" style={{ marginBottom: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
          <input className="input" style={{ paddingLeft: 38 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari tema hadis (akhlak, sabar, ilmu, sedekah)..." />
        </div>
        {['all', 'Shahih', 'Hasan', 'saved'].map((g) => (
          <button key={g} type="button" className={`btn btn-sm ${grade === g ? 'btn-primary' : 'btn-outline'}`} onClick={() => setGrade(g)}>
            {g === 'all' ? 'Semua' : g === 'saved' ? `Tersimpan (${saved.length})` : g}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>Memuat koleksi hadis...</div>
      ) : (
        <div className="grid-2">
          {filtered.map((h) => {
            const isSaved = saved.includes(h.id);
            return (
              <article key={h.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 16 }}>{h.title}</strong>
                  <span className="badge badge-emerald">{h.grade}</span>
                </div>
                <div className="arabic" style={{ fontSize: 25, color: 'var(--primary)' }}>{h.arabic}</div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)', flex: 1 }}>
                  “{h.translationId}”
                </p>
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{h.book} No. {h.number} · {h.narrator}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleSave(h.id)}>
                      <Bookmark size={12} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Disimpan' : 'Simpan'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        void navigator.clipboard?.writeText(`${h.arabic}\n"${h.translationId}" (${h.book} No. ${h.number})`);
                        setCopiedId(h.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                    >
                      {copiedId === h.id ? <Check size={12} /> : <Copy size={12} />} Salin
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/ai?q=${encodeURIComponent(`Jelaskan makna hadis "${h.title}" (${h.book} No. ${h.number})`)}`)}
                    >
                      <Sparkles size={12} /> AI
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ModulePageShell>
  );
};

/* ==============================
 * 8. SMART MASJID (/modules/masjid)
 * ============================== */
type NearbyMasjidItem = Awaited<ReturnType<typeof webApi.getNearbyMasjids>>['data']['items'][number];

function fmtDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export const MasjidModulePage: React.FC<ModulePageProps> = () => {
  const [originLabel, setOriginLabel] = useState('Jakarta');
  const [coords, setCoords] = useState<{ lat: number; lon: number }>({
    lat: INDONESIAN_CITIES[0].lat,
    lon: INDONESIAN_CITIES[0].lon,
  });
  const [radiusKm, setRadiusKm] = useState(5);
  const [q, setQ] = useState('');
  const [sourceInfo, setSourceInfo] = useState<{ source: string; liveCount: number; withinRadiusCount: number } | null>(null);
  const [items, setItems] = useState<NearbyMasjidItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const loadNearby = useCallback(async () => {
    setLoading(true);
    try {
      const res = await webApi.getNearbyMasjids({
        lat: coords.lat,
        lon: coords.lon,
        radiusKm,
        search: q,
      });
      setItems(res.data.items);
      setSourceInfo({
        source: res.data.source,
        liveCount: res.data.liveCount,
        withinRadiusCount: res.data.withinRadiusCount,
      });
    } catch {
      // Fallback gracefully to curated list if offline
      try {
        const fb = await webApi.getMasjids(q);
        setItems(
          fb.data.map((m) => ({
            ...m,
            lat: m.lat ?? -6.2088,
            lon: m.lon ?? 106.8456,
            source: m.source ?? 'directory',
            distanceKm: m.distanceKm ?? 0,
          })),
        );
      } catch {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [coords, radiusKm, q]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadNearby();
    }, 220);
    return () => clearTimeout(t);
  }, [loadNearby]);

  const handleUseGps = () => {
    setGpsNotice(null);
    if (!navigator.geolocation) {
      setGpsNotice({ ok: false, text: 'Browser Anda tidak mendukung deteksi GPS. Pilih kota dari daftar.' });
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setOriginLabel('Lokasi GPS Anda');
        setGpsNotice({
          ok: true,
          text: `Lokasi GPS aktif (akurasi ±${Math.round(pos.coords.accuracy)} m). Masjid diurutkan dari yang paling dekat!`,
        });
        setGpsBusy(false);
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Izin lokasi ditolak di browser. Klik ikon gembok/pengaturan di address bar lalu izinkan Lokasi, atau pilih kota di sebelah.'
            : err.code === err.TIMEOUT
              ? 'Deteksi GPS terlalu lama (timeout). Pastikan koneksi/lokasi aktif atau pilih kota manual.'
              : 'Posisi GPS tidak tersedia di perangkat ini. Silakan pilih kota/kabupaten dari tombol sebelah.';
        setGpsNotice({ ok: false, text: msg });
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const closest = items[0] ?? null;

  return (
    <ModulePageShell
      toolKey="masjid"
      title="Smart Masjid Directory"
      category="Komunitas & Sosial"
      gradient="linear-gradient(135deg, rgba(2,132,199,0.92) 0%, rgba(6,78,59,0.94) 100%)"
      icon={MapPin}
      heroStat={{
        label: `Terdekat dari ${originLabel}`,
        value: closest ? fmtDistance(closest.distanceKm) : `${items.length} Masjid`,
        sub: closest ? `${closest.name} (${items.length} hasil terurut)` : 'Aktifkan GPS atau pilih kota',
      }}
    >
      {/* GPS, City & Radius Controls */}
      <div className="card" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <button type="button" className="btn btn-primary" disabled={gpsBusy} onClick={handleUseGps}>
            <LocateFixed size={16} /> {gpsBusy ? 'Mencari GPS...' : 'Gunakan Lokasi Saya (GPS)'}
          </button>

          <RegionCityPicker
            valueLabel={originLabel}
            gpsBusy={gpsBusy}
            onUseGps={handleUseGps}
            onSelect={(loc) => {
              setOriginLabel(loc.label);
              setCoords({ lat: loc.lat, lon: loc.lon });
              setGpsNotice({
                ok: true,
                text: `Menampilkan masjid terdekat di sekitar ${loc.label}${loc.provinceName ? `, ${loc.provinceName}` : ''}.`,
              });
            }}
          />

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[2, 5, 10, 25].map((r) => (
              <button
                key={r}
                type="button"
                className={`btn btn-sm ${radiusKm === r ? 'btn-gold' : 'btn-outline'}`}
                onClick={() => setRadiusKm(r)}
              >
                Radius {r} km
              </button>
            ))}
          </div>

          <a
            href={`https://www.google.com/maps/search/${encodeURIComponent(q.trim() ? `masjid ${q.trim()} ${originLabel}` : 'masjid')}/@${coords.lat},${coords.lon},15z`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline btn-sm"
            title="Cari langsung di Google Maps (termasuk masjid baru yang belum terpetakan di OpenStreetMap)"
          >
            <ExternalLink size={14} /> Cari di Google Maps
          </a>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter nama masjid, jalan, atau fasilitas (mis. Parkir, AC, Disabilitas)..."
            />
          </div>
          {sourceInfo ? (
            <span
              className={`badge ${sourceInfo.liveCount > 0 ? 'badge-emerald' : 'badge-info'}`}
              style={{ padding: '7px 12px', whiteSpace: 'normal', lineHeight: 1.35, maxWidth: '100%' }}
            >
              {sourceInfo.liveCount > 0
                ? `${sourceInfo.liveCount} masjid live (OpenStreetMap) + kurasi · Diurutkan terdekat`
                : 'Direktori kurasi Nusantara · Diurutkan terdekat'}
            </span>
          ) : null}
        </div>

        {gpsNotice ? (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 12,
              fontSize: 13,
              fontWeight: 600,
              lineHeight: 1.5,
              wordBreak: 'break-word',
              background: gpsNotice.ok ? 'var(--primary-soft)' : 'var(--warning-soft)',
              color: gpsNotice.ok ? 'var(--primary)' : 'var(--warning)',
              border: `1px solid ${gpsNotice.ok ? 'rgba(4,120,87,0.2)' : 'rgba(217,119,6,0.28)'}`,
            }}
          >
            <LocateFixed size={15} style={{ flexShrink: 0 }} />
            <span>{gpsNotice.text}</span>
          </div>
        ) : null}
      </div>

      {/* #1 Nearest Masjid Spotlight */}
      {!loading && closest ? (
        <div
          className="card"
          style={{
            marginBottom: 18,
            borderLeft: '5px solid var(--primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
            background: 'var(--primary-soft)',
          }}
        >
          <div style={{ flex: 1, minWidth: 220 }}>
            <span className="badge badge-gold" style={{ marginBottom: 6 }}>
              <Navigation size={11} /> #1 Paling Dekat · {fmtDistance(closest.distanceKm)}
            </span>
            <h2 style={{ margin: '0 0 4px', fontSize: 20, wordBreak: 'break-word' }}>{closest.name}</h2>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
              {closest.address} · <strong>{closest.city}</strong>
            </div>
          </div>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${closest.lat},${closest.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{ flexShrink: 0 }}
          >
            <Navigation size={15} /> Petunjuk Arah Google Maps
          </a>
        </div>
      ) : null}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <span className="typing-dots"><span /><span /><span /></span>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, marginTop: 10 }}>
            Mencari masjid terdekat di sekitar {originLabel} (radius {radiusKm} km)...
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
          Tidak ditemukan masjid pada kata kunci tersebut. Coba perbesar radius atau hapus filter pencarian.
        </div>
      ) : (
        <div className="grid-2">
          {items.map((m, idx) => {
            const open = selectedSlug === m.slug;
            return (
              <article
                key={m.slug}
                className="card card-interactive"
                onClick={() => setSelectedSlug(open ? null : m.slug)}
                style={{ borderColor: open ? 'var(--primary)' : undefined, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 2 }}>
                      #{idx + 1} · {m.source === 'openstreetmap' ? 'Live OpenStreetMap' : 'Direktori Kurasi SIRAJ'}
                    </div>
                    <h3 style={{ margin: 0, fontSize: 17 }}>{m.name}</h3>
                  </div>
                  <span className="badge badge-emerald" style={{ whiteSpace: 'nowrap' }}>
                    <MapPin size={11} /> {fmtDistance(m.distanceKm)}
                  </span>
                </div>

                <div style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1 }}>
                  {m.address} · <strong>{m.city}</strong>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(m.facilities ?? []).map((f) => (
                    <span key={f} className="badge badge-info">{f}</span>
                  ))}
                </div>

                {open ? (
                  <div style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div><strong>Imam / Jadwal:</strong> {m.imamSchedule}</div>
                    {m.kajianSchedule?.length ? (
                      <div>
                        <strong>Jadwal Kajian:</strong>
                        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                          {m.kajianSchedule.map((k, ki) => (
                            <li key={ki}><strong>{k.day}:</strong> {k.topic} ({k.speaker})</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {m.announcement ? (
                      <div style={{ color: 'var(--primary)', fontWeight: 600 }}>Info: {m.announcement}</div>
                    ) : null}
                  </div>
                ) : null}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lon}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink size={13} /> Rute Maps
                  </a>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void navigator.clipboard?.writeText(`${m.name}, ${m.address}, ${m.city}`);
                      setCopiedSlug(m.slug);
                      setTimeout(() => setCopiedSlug(null), 1500);
                    }}
                  >
                    {copiedSlug === m.slug ? <Check size={13} /> : <Copy size={13} />}
                    {copiedSlug === m.slug ? 'Disalin' : 'Salin Alamat'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ModulePageShell>
  );
};

/* ===================================
 * 9. SMART KALENDER (/modules/kalender)
 * =================================== */
export const KalenderModulePage: React.FC<ModulePageProps> = () => {
  const navigate = useNavigate();
  const [kalender, setKalender] = useState<Awaited<ReturnType<typeof webApi.getKalender>>['data'] | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('siraj_sunnah_checks') || '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });

  useEffect(() => {
    webApi.getKalender().then((r) => setKalender(r.data)).catch(() => undefined);
  }, []);

  const sunnahList = [
    'Membaca doa pagi & petang',
    'Salat Dhuha minimal 2 rakaat',
    'Sedekah meski sedikit hari ini',
    'Membaca minimal 1 halaman Al-Qur’an',
    'Menjaga lisan & adab digital',
  ];

  const toggleSunnah = (label: string) => {
    const next = { ...checked, [label]: !checked[label] };
    setChecked(next);
    localStorage.setItem('siraj_sunnah_checks', JSON.stringify(next));
  };

  return (
    <ModulePageShell
      toolKey="kalender"
      title="Smart Kalender Muslim"
      category="Ibadah & Ilmu"
      gradient="linear-gradient(135deg, rgba(161,126,18,0.92) 0%, rgba(6,78,59,0.94) 100%)"
      icon={Calendar}
      heroStat={{
        label: 'Hari Ini (Hijriah)',
        value: kalender?.todayHijri || 'Memuat...',
        sub: kalender?.todayGregorian || 'Kalender Islam Indonesia',
      }}
    >
      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ background: 'var(--primary-soft)' }}>
            <span className="badge badge-gold" style={{ marginBottom: 8 }}>Rekomendasi Amalan Hari Ini</span>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{kalender?.sunnahToday || 'Memuat amalan sunah...'}</div>
          </div>

          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Hari Besar Islam Mendatang</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(kalender?.upcomingEvents ?? []).map((ev) => (
                <div key={ev.name} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <strong style={{ fontSize: 15 }}>{ev.name}</strong>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {ev.hijriLabel} · <span className="badge badge-gold">{ev.type}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => navigate(`/ai?q=${encodeURIComponent(`Jelaskan sejarah dan amalan sunah pada ${ev.name} (${ev.hijriLabel})`)}`)}
                  >
                    <Sparkles size={13} /> Pelajari di AI
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Checklist Amalan Sunah Ringan</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sunnahList.map((label) => {
              const done = Boolean(checked[label]);
              return (
                <button
                  key={label}
                  type="button"
                  className={`btn ${done ? 'btn-primary' : 'btn-outline'}`}
                  style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                  onClick={() => toggleSunnah(label)}
                >
                  <CheckCircle2 size={16} /> {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ModulePageShell>
  );
};

/* ======================================
 * 10. SMART MUHASABAH (/modules/muhasabah)
 * ====================================== */
export const MuhasabahModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof webApi.getJournals>>['data'] | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap'>('bersyukur');
  const [selfRating, setSelfRating] = useState(4);
  const [moodFilter, setMoodFilter] = useState('all');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setData((await webApi.getJournals()).data);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal memuat jurnal.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin('/modules/muhasabah');
      return;
    }
    try {
      await webApi.createJournal({ title: title.trim(), content: content.trim(), mood, selfRating });
      setTitle('');
      setContent('');
      setMsg({ ok: true, text: 'Jurnal refleksi tersimpan aman (terenkripsi AES-256-GCM).' });
      await load();
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof WebApiError ? e2.message : 'Gagal menyimpan jurnal.' });
    }
  };

  const prompts = [
    '3 nikmat kecil yang paling aku syukuri hari ini',
    'Hal apa yang membuat hatiku gelisah & bagaimana menenangkannya',
    '1 kebiasaan baik yang ingin aku tingkatkan besok',
  ];

  return (
    <ModulePageShell
      toolKey="muhasabah"
      title="Smart Muhasabah Journal"
      category="Ibadah & Ilmu"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.96) 0%, rgba(109,40,217,0.82) 100%)"
      icon={Sparkles}
      heroStat={{
        label: 'Total Jurnal Privat',
        value: `${data?.stats.totalEntries ?? 0} Entri`,
        sub: data ? `Rata-rata rating diri: ${data.stats.averageSelfRating.toFixed(1)}/5` : 'Terenkripsi AES-256-GCM per akun',
      }}
    >
      {!session ? (
        <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, background: 'var(--accent-soft)' }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Jurnal Muhasabah dienkripsi privat per akun. Masuk untuk mulai menulis refleksi harian Anda.</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onRequireLogin('/modules/muhasabah')}>
            <Lock size={14} /> Masuk Akun
          </button>
        </div>
      ) : (
        <div className="module-split-grid">
          <form onSubmit={(e) => void handleSave(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Tulis Refleksi Hari Ini</h2>
            {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{msg.text}</div> : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {prompts.map((p) => (
                <button key={p} type="button" className="btn btn-outline btn-sm" onClick={() => setTitle(p)}>
                  + {p}
                </button>
              ))}
            </div>
            <input className="input" required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul refleksi malam ini" />
            <textarea className="textarea" rows={5} required minLength={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Tuliskan evaluasi niat, rasa syukur, dan doa..." />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(['tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'] as const).map((m) => (
                <button key={m} type="button" className={`btn btn-sm ${mood === m ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMood(m)}>
                  {m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, marginRight: 4 }}>Rating Diri:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setSelfRating(n)}>
                    <Star size={14} fill={n <= selfRating ? '#C9A227' : 'none'} color={n <= selfRating ? '#C9A227' : undefined} />
                  </button>
                ))}
              </div>
              <button type="submit" className="btn btn-primary">Simpan Jurnal Terenkripsi</button>
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['all', 'tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'].map((m) => (
                <button key={m} type="button" className={`btn btn-sm ${moodFilter === m ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMoodFilter(m)}>
                  {m === 'all' ? 'Semua Mood' : m}
                </button>
              ))}
            </div>
            {(data?.items ?? [])
              .filter((j) => moodFilter === 'all' || j.mood === moodFilter)
              .map((j) => (
                <div key={j.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{j.title}</strong>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className="badge badge-emerald">{j.mood}</span>
                      <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => void webApi.deleteJournal(j.id).then(load)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: '8px 0 6px', fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{j.content}</p>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{j.entryDateKey} · Rating {j.selfRating}/5</div>
                </div>
              ))}
          </div>
        </div>
      )}
    </ModulePageShell>
  );
};
