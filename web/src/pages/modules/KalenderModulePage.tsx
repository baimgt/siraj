import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { ModulePageShell } from '../../components/ModulePageShell';
import { ModulePageProps } from './EconomyModules';
import { webApi } from '../../services/api';

interface HijriParts {
  day: number;
  month: number; // 1..12
  year: number;
  monthName: string;
  formatted: string;
}

const HIJRI_MONTHS_INFO: Array<{
  num: number;
  name: string;
  arabic: string;
  isHaram: boolean;
  meaning: string;
  highlight: string;
  practices: string;
}> = [
  { num: 1, name: 'Muharram', arabic: 'المحرّم', isHaram: true, meaning: 'Bulan yang dimuliakan', highlight: 'Tahun Baru Islam (1 Muharram) & Hari Asyura (10 Muharram).', practices: 'Puasa Tasu’a (9) & Asyura (10), memperbanyak amal saleh.' },
  { num: 2, name: 'Safar', arabic: 'صفر', isHaram: false, meaning: 'Bulan pengosongan/perjalanan', highlight: 'Bulan dakwah dan penguatan tauhid (menghindari tahayul).', practices: 'Puasa Senin-Kamis, Ayyamul Bidh, dzikir & tawakal.' },
  { num: 3, name: 'Rabiul Awal', arabic: 'ربيع الأول', isHaram: false, meaning: 'Awal musim semi', highlight: 'Bulan kelahiran & wafat Nabi Muhammad SAW (12 Rabiul Awal).', practices: 'Memperbanyak shalawat dan meneladani sirah nabawiyah.' },
  { num: 4, name: 'Rabiul Akhir', arabic: 'ربيع الآخر', isHaram: false, meaning: 'Akhir musim semi', highlight: 'Bulan penguatan ilmu dan istiqamah ibadah.', practices: 'Tadarus Al-Qur’an, sedekah, dan puasa sunah.' },
  { num: 5, name: 'Jumadil Awal', arabic: 'جمادى الأولى', isHaram: false, meaning: 'Musim kering pertama', highlight: 'Momentum menjaga konsistensi amal harian.', practices: 'Salat berjamaah, kajian rutin, dan Ayyamul Bidh.' },
  { num: 6, name: 'Jumadil Akhir', arabic: 'جمادى الآخرة', isHaram: false, meaning: 'Musim kering kedua', highlight: 'Persiapan ruhiyah menuju bulan Rajab.', practices: 'Istighfar, evaluasi diri (muhasabah), dan puasa sunah.' },
  { num: 7, name: 'Rajab', arabic: 'رجب', isHaram: true, meaning: 'Bulan yang diagungkan', highlight: 'Peringatan Isra Mi’raj Nabi Muhammad SAW (27 Rajab).', practices: 'Menjaga kualitas salat 5 waktu, istighfar & menjauhi maksiat.' },
  { num: 8, name: 'Sya’ban', arabic: 'شعبان', isHaram: false, meaning: 'Bulan berpencar / persiapan', highlight: 'Malam Nishfu Sya’ban (15 Sya’ban) & pemanasan Ramadan.', practices: 'Memperbanyak puasa sunah, qadha puasa, dan tilawah.' },
  { num: 9, name: 'Ramadan', arabic: 'رمضان', isHaram: false, meaning: 'Bulan yang membakar dosa', highlight: 'Puasa wajib, Nuzulul Qur’an (17), & Lailatul Qadar (10 malam akhir).', practices: 'Puasa, tarawih, tadarus khatam, zakat fitrah & itikaf.' },
  { num: 10, name: 'Syawal', arabic: 'شوّال', isHaram: false, meaning: 'Bulan peningkatan', highlight: 'Hari Raya Idulfitri (1 Syawal) & sunah puasa 6 hari.', practices: 'Silaturahmi, saling memaafkan, dan puasa 6 hari Syawal.' },
  { num: 11, name: 'Dzulqa’dah', arabic: 'ذو القعدة', isHaram: true, meaning: 'Bulan duduk (gencatan senjata)', highlight: 'Salah satu bulan haji dan bulan mulia.', practices: 'Memperbanyak dzikir, sedekah, dan menjaga lisan.' },
  { num: 12, name: 'Dzulhijjah', arabic: 'ذو الحجة', isHaram: true, meaning: 'Bulan ibadah haji', highlight: 'Puasa Arafah (9), Iduladha (10), & Hari Tasyrik (11–13).', practices: 'Amal saleh 10 hari awal, puasa Arafah, takbiran & kurban.' },
];

const SPECIAL_HIJRI_EVENTS: Record<string, { title: string; type: 'hari_besar' | 'puasa' | 'ramadan'; detail: string; niat?: { arabic: string; latin: string; meaning: string } }> = {
  '1-1': { title: 'Tahun Baru Islam', type: 'hari_besar', detail: 'Momentum hijrah menuju pribadi yang lebih taat, bermanfaat, dan berakhlak mulia.' },
  '1-9': { title: 'Puasa Sunah Tasu’a', type: 'puasa', detail: 'Disunahkan berpuasa sehari sebelum Asyura sebagai pembeda.' },
  '1-10': {
    title: 'Puasa Sunah Asyura',
    type: 'puasa',
    detail: 'Dianjurkan Rasulullah SAW; menjadi sebab diampuninya dosa-dosa kecil setahun sebelumnya (HR. Muslim).',
    niat: {
      arabic: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ سُنَّةِ عَاشُوْرَاءَ لِلّٰهِ تَعَالَى',
      latin: 'Nawaitu shauma ghadin ‘an adaa’i sunnatil ‘Aasyuuraa lillaahi ta’aalaa.',
      meaning: 'Saya niat puasa sunah Asyura esok hari karena Allah Ta’ala.',
    },
  },
  '3-12': { title: 'Maulid Nabi Muhammad SAW', type: 'hari_besar', detail: 'Mengingat kelahiran Rasulullah SAW, memperbanyak shalawat, dan meneladani akhlaknya.' },
  '7-27': { title: 'Isra Mi’raj Nabi Muhammad SAW', type: 'hari_besar', detail: 'Peristiwa agung diterimanya perintah salat 5 waktu secara langsung oleh Rasulullah SAW.' },
  '8-15': { title: 'Nishfu Sya’ban', type: 'hari_besar', detail: 'Pertengahan bulan Sya’ban — momentum muhasabah dan persiapan menyambut Ramadan.' },
  '9-1': { title: 'Awal Bulan Suci Ramadan', type: 'ramadan', detail: 'Dimulainya kewajiban puasa Ramadan sebulan penuh (penetapan resmi mengikuti Sidang Isbat Kemenag RI).' },
  '9-17': { title: 'Nuzulul Qur’an', type: 'ramadan', detail: 'Peringatan turunnya wahyu pertama Al-Qur’an — perbanyak tadarus dan tadabbur.' },
  '10-1': { title: 'Hari Raya Idulfitri', type: 'hari_besar', detail: 'Hari kemenangan umat Islam (haram berpuasa). Sunah salat Id, takbiran & silaturahmi.' },
  '12-9': {
    title: 'Puasa Sunah Arafah',
    type: 'puasa',
    detail: 'Sangat utama bagi yang tidak berhaji — menghapus dosa setahun lalu dan setahun mendatang (HR. Muslim).',
    niat: {
      arabic: 'نَوَيْتُ صَوْمَ عَرَفَةَ سُنَّةً لِلّٰهِ تَعَالَى',
      latin: 'Nawaitu shauma ‘Arafata sunnatan lillaahi ta’aalaa.',
      meaning: 'Saya niat puasa sunah Arafah karena Allah Ta’ala.',
    },
  },
  '12-10': { title: 'Hari Raya Iduladha', type: 'hari_besar', detail: 'Hari raya kurban (haram berpuasa). Sunah salat Id dan menyembelih hewan kurban bagi yang mampu.' },
  '12-11': { title: 'Hari Tasyrik ke-1', type: 'hari_besar', detail: 'Hari makan, minum, dan berdzikir kepada Allah (dilarang berpuasa).' },
  '12-12': { title: 'Hari Tasyrik ke-2', type: 'hari_besar', detail: 'Hari makan, minum, dan berdzikir kepada Allah (dilarang berpuasa).' },
  '12-13': { title: 'Hari Tasyrik ke-3', type: 'hari_besar', detail: 'Hari terakhir Tasyrik (dilarang berpuasa).' },
};

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function getHijriParts(date: Date): HijriParts {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(date);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const year = Number(parts.find((p) => p.type === 'year')?.value || 1448);
    const monthName = HIJRI_MONTHS_INFO[month - 1]?.name || `Bulan ${month}`;
    return {
      day,
      month,
      year,
      monthName,
      formatted: `${day} ${monthName} ${year} H`,
    };
  } catch {
    return { day: 1, month: 1, year: 1448, monthName: 'Muharram', formatted: 'Kalender Hijriah' };
  }
}

function getMoonPhaseMeta(hijriDay: number): { emoji: string; label: string; desc: string; percent: number } {
  if (hijriDay <= 2) return { emoji: '🌑', label: 'Hilal / Bulan Baru', desc: 'Awal bulan Hijriah baru dimulai setelah matahari terbenam.', percent: 5 };
  if (hijriDay <= 6) return { emoji: '🌒', label: 'Sabit Awal (Hilal Muda)', desc: 'Cahaya bulan mulai terlihat di ufuk barat saat Maghrib.', percent: 25 };
  if (hijriDay <= 11) return { emoji: '🌓', label: 'Kuartal Pertama', desc: 'Menuju pertengahan bulan — persiapan puasa Ayyamul Bidh.', percent: 50 };
  if (hijriDay <= 16) return { emoji: '🌕', label: 'Bulan Purnama (Ayyamul Bidh)', desc: 'Hari-hari putih (13–15 Hijriah), disunahkan berpuasa 3 hari.', percent: 100 };
  if (hijriDay <= 22) return { emoji: '🌖', label: 'Cembung Akhir', desc: 'Bulan mulai mengecil setelah fase purnama.', percent: 72 };
  if (hijriDay <= 27) return { emoji: '🌘', label: 'Sabit Akhir', desc: 'Tampak dini hari sebelum fajar di ufuk timur.', percent: 28 };
  return { emoji: '🌑', label: 'Akhir Bulan (Ijtimak)', desc: 'Menjelang pergantian bulan Hijriah berikutnya.', percent: 8 };
}

function sameDate(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function getDateTags(date: Date, hijri: HijriParts) {
  const dow = date.getDay();
  const special = SPECIAL_HIJRI_EVENTS[`${hijri.month}-${hijri.day}`] || null;
  const isTasyrikOrEid = ['10-1', '12-10', '12-11', '12-12', '12-13'].includes(`${hijri.month}-${hijri.day}`);
  const isAyyamulBidh = [13, 14, 15].includes(hijri.day) && !isTasyrikOrEid && hijri.month !== 9;
  const isSeninKamis = (dow === 1 || dow === 4) && !isTasyrikOrEid && hijri.month !== 9;
  const isFriday = dow === 5;
  return { special, isTasyrikOrEid, isAyyamulBidh, isSeninKamis, isFriday };
}

function toInputDateValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DAILY_SUNNAH = [
  'Dzikir pagi & petang',
  'Salat Dhuha (min. 2 rakaat)',
  'Tilawah Al-Qur’an minimal 1 halaman',
  'Sedekah meski sedikit hari ini',
  'Shalawat kepada Nabi Muhammad SAW',
  'Menjaga lisan & adab di media sosial',
];

export const KalenderModulePage: React.FC<ModulePageProps> = () => {
  const navigate = useNavigate();
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  }, []);
  const todayHijri = useMemo(() => getHijriParts(today), [today]);
  const todayKey = toInputDateValue(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [explorerMonth, setExplorerMonth] = useState<number>(todayHijri.month);
  const [transparency, setTransparency] = useState('Hisab Ummul Qura / Kriteria MABIMS Kemenag RI');

  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(`siraj_sunnah_${todayKey}`) || '{}') as Record<string, boolean>;
      return parsed;
    } catch {
      return {};
    }
  });

  useEffect(() => {
    webApi
      .getKalender()
      .then((res) => {
        if ((res.data as { methodTransparency?: string }).methodTransparency) {
          setTransparency((res.data as { methodTransparency?: string }).methodTransparency!);
        }
      })
      .catch(() => undefined);
  }, []);

  const toggleSunnah = (label: string) => {
    const next = { ...checked, [label]: !checked[label] };
    setChecked(next);
    localStorage.setItem(`siraj_sunnah_${todayKey}`, JSON.stringify(next));
  };

  const monthCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    const startDow = first.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ date: Date | null; hijri: HijriParts | null }> = [];
    for (let i = 0; i < startDow; i++) cells.push({ date: null, hijri: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(viewYear, viewMonth, d, 12, 0, 0);
      cells.push({ date, hijri: getHijriParts(date) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthHeaderLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(
        new Date(viewYear, viewMonth, 15, 12, 0, 0),
      ),
    [viewYear, viewMonth],
  );

  const hijriSpanLabel = useMemo(() => {
    const firstHijri = getHijriParts(new Date(viewYear, viewMonth, 1, 12, 0, 0));
    const lastHijri = getHijriParts(new Date(viewYear, viewMonth + 1, 0, 12, 0, 0));
    if (firstHijri.month === lastHijri.month && firstHijri.year === lastHijri.year) {
      return `${firstHijri.monthName} ${firstHijri.year} H`;
    }
    if (firstHijri.year === lastHijri.year) {
      return `${firstHijri.monthName} – ${lastHijri.monthName} ${firstHijri.year} H`;
    }
    return `${firstHijri.monthName} ${firstHijri.year} H – ${lastHijri.monthName} ${lastHijri.year} H`;
  }, [viewYear, viewMonth]);

  const selectedHijri = useMemo(() => getHijriParts(selectedDate), [selectedDate]);
  const selectedTags = useMemo(() => getDateTags(selectedDate, selectedHijri), [selectedDate, selectedHijri]);
  const selectedPhase = useMemo(() => getMoonPhaseMeta(selectedHijri.day), [selectedHijri.day]);
  const selectedGregorianLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(selectedDate),
    [selectedDate],
  );

  // Real forward scan for upcoming major Islamic dates with accurate countdown days
  const upcomingMilestones = useMemo(() => {
    const targets = [
      { key: '1-1', label: 'Tahun Baru Islam' },
      { key: '1-10', label: 'Puasa Asyura' },
      { key: '3-12', label: 'Maulid Nabi SAW' },
      { key: '7-27', label: 'Isra Mi’raj' },
      { key: '8-15', label: 'Nishfu Sya’ban' },
      { key: '9-1', label: 'Awal Ramadan' },
      { key: '9-17', label: 'Nuzulul Qur’an' },
      { key: '10-1', label: 'Idulfitri' },
      { key: '12-9', label: 'Puasa Arafah' },
      { key: '12-10', label: 'Iduladha' },
    ];
    const found: Array<{ key: string; label: string; daysAway: number; date: Date; hijri: HijriParts }> = [];
    const seen = new Set<string>();
    for (let offset = 0; offset <= 370; offset++) {
      const d = new Date(today.getTime() + offset * 86_400_000);
      const h = getHijriParts(d);
      const k = `${h.month}-${h.day}`;
      if (seen.has(k)) continue;
      const t = targets.find((x) => x.key === k);
      if (t) {
        seen.add(k);
        found.push({ key: k, label: t.label, daysAway: offset, date: d, hijri: h });
      }
      if (found.length >= 8) break;
    }
    return found;
  }, [today]);

  const activeExplorer = HIJRI_MONTHS_INFO[explorerMonth - 1] || HIJRI_MONTHS_INFO[0];
  const sunnahDoneCount = DAILY_SUNNAH.filter((s) => checked[s]).length;
  const sunnahPct = Math.round((sunnahDoneCount / DAILY_SUNNAH.length) * 100);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const jumpToDate = (d: Date) => {
    const normalized = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
    setViewYear(normalized.getFullYear());
    setViewMonth(normalized.getMonth());
    setSelectedDate(normalized);
  };

  return (
    <ModulePageShell
      toolKey="kalender"
      title="Smart Kalender Muslim"
      category="Ibadah & Ilmu"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.96) 0%, rgba(161,126,18,0.88) 65%, rgba(15,118,110,0.92) 100%)"
      icon={Calendar}
      heroStat={{
        label: 'Hari Ini · Hijriah',
        value: todayHijri.formatted,
        sub: `${getMoonPhaseMeta(todayHijri.day).emoji} ${getMoonPhaseMeta(todayHijri.day).label} · ${sunnahDoneCount}/${DAILY_SUNNAH.length} sunah`,
      }}
    >
      {/* Top Interactive Quick Bar: Converter + Legend */}
      <div className="card" style={{ marginBottom: 18, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <span className="badge badge-emerald" style={{ padding: '7px 11px' }}>
            <ArrowLeftRight size={13} /> Konverter Tanggal Masehi ↔ Hijriah
          </span>
          <input
            type="date"
            className="input"
            style={{ width: 'auto', padding: '7px 12px', fontSize: 13.5, fontWeight: 700 }}
            value={toInputDateValue(selectedDate)}
            onChange={(e) => {
              if (!e.target.value) return;
              const [y, m, d] = e.target.value.split('-').map(Number);
              if (y && m && d) jumpToDate(new Date(y, m - 1, d, 12, 0, 0));
            }}
          />
          <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--primary)' }}>
            = {selectedHijri.formatted}
          </span>
        </div>
        <button type="button" className="btn btn-gold btn-sm" onClick={() => jumpToDate(today)}>
          <Sun size={14} /> Kembali ke Hari Ini
        </button>
      </div>

      {/* Main 2-Column Interactive Dual Calendar + Day Detail Panel */}
      <div className="module-split-grid">
        {/* LEFT: Dual Calendar Grid */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 22, textTransform: 'capitalize' }}>{monthHeaderLabel}</h2>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', marginTop: 2 }}>
                {hijriSpanLabel}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya">
                <ChevronLeft size={18} />
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => jumpToDate(today)}>
                Hari Ini
              </button>
              <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 6 }}>
            {WEEKDAYS.map((wd, idx) => (
              <div
                key={wd}
                style={{
                  textAlign: 'center',
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: idx === 5 ? 'var(--primary)' : 'var(--text-muted)',
                  padding: '4px 0',
                }}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {monthCells.map((cell, idx) => {
              if (!cell.date || !cell.hijri) {
                return <div key={`empty-${idx}`} style={{ minHeight: 62 }} />;
              }
              const isToday = sameDate(cell.date, today);
              const isSelected = sameDate(cell.date, selectedDate);
              const tags = getDateTags(cell.date, cell.hijri);

              return (
                <button
                  key={cell.date.toISOString()}
                  type="button"
                  onClick={() => setSelectedDate(cell.date!)}
                  title={`${cell.date.getDate()} ${monthHeaderLabel} · ${cell.hijri.formatted}`}
                  style={{
                    minHeight: 66,
                    padding: '6px 5px',
                    borderRadius: 14,
                    border: isSelected
                      ? '2px solid var(--primary)'
                      : isToday
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                    background: isSelected
                      ? 'var(--primary-soft)'
                      : tags.special
                        ? 'var(--accent-soft)'
                        : 'var(--bg-soft)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    color: 'var(--text)',
                    transition: 'transform 0.14s ease, border-color 0.14s ease',
                  }}
                >
                  <div style={{ fontSize: 15, fontWeight: 800, color: tags.isFriday ? 'var(--primary)' : 'inherit' }}>
                    {cell.date.getDate()}
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                    {cell.hijri.day} {cell.hijri.monthName.slice(0, 3)}
                  </div>
                  <div style={{ display: 'flex', gap: 3, minHeight: 6, alignItems: 'center' }}>
                    {tags.special ? (
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--danger)' }} />
                    ) : null}
                    {tags.isAyyamulBidh ? (
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)' }} />
                    ) : null}
                    {tags.isSeninKamis ? (
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--info)' }} />
                    ) : null}
                    {tags.isFriday ? (
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary)' }} />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Legend */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--primary)', marginRight: 5 }} />Jumat (Sayyidul Ayyam)</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--info)', marginRight: 5 }} />Puasa Senin–Kamis</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', marginRight: 5 }} />Ayyamul Bidh (13–15 H)</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--danger)', marginRight: 5 }} />Hari Besar / Momen Khusus</span>
          </div>
        </div>

        {/* RIGHT: Sticky Selected Day Detail Inspector */}
        <div className="module-sticky-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ borderLeft: '4px solid var(--accent)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="badge badge-gold">Detail Tanggal Terpilih</span>
              {sameDate(selectedDate, today) ? <span className="badge badge-emerald">Hari Ini</span> : null}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)' }}>{selectedHijri.formatted}</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>{selectedGregorianLabel}</div>

            {/* Moon Phase Visual Meter */}
            <div style={{ marginTop: 14, padding: 12, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 28, lineHeight: 1 }}>{selectedPhase.emoji}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>
                    Fase Bulan: {selectedPhase.label} (Hari ke-{selectedHijri.day}/30)
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{selectedPhase.desc}</div>
                </div>
              </div>
              <div className="progress-track" style={{ height: 6, marginTop: 10 }}>
                <div className="progress-fill" style={{ width: `${Math.round((selectedHijri.day / 30) * 100)}%` }} />
              </div>
            </div>

            {/* Badges & Recommendations for selected day */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
              {selectedTags.special ? <span className="badge badge-danger">{selectedTags.special.title}</span> : null}
              {selectedTags.isAyyamulBidh ? <span className="badge badge-gold">Puasa Ayyamul Bidh</span> : null}
              {selectedTags.isSeninKamis ? (
                <span className="badge badge-info">Puasa Sunah {selectedDate.getDay() === 1 ? 'Senin' : 'Kamis'}</span>
              ) : null}
              {selectedTags.isFriday ? <span className="badge badge-emerald">Hari Jumat · Al-Kahf</span> : null}
              {!selectedTags.special && !selectedTags.isAyyamulBidh && !selectedTags.isSeninKamis && !selectedTags.isFriday ? (
                <span className="badge badge-info">Hari Amalan Harian</span>
              ) : null}
            </div>

            <div style={{ marginTop: 12, fontSize: 13, lineHeight: 1.65, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedTags.special ? <div><strong>Momen Khusus:</strong> {selectedTags.special.detail}</div> : null}
              {selectedTags.isAyyamulBidh ? (
                <div><strong>Puasa Ayyamul Bidh:</strong> Tanggal 13, 14, dan 15 Hijriah disunahkan berpuasa 3 hari setiap bulan — pahalanya seperti puasa sepanjang tahun (HR. Bukhari &amp; Muslim).</div>
              ) : null}
              {selectedTags.isSeninKamis ? (
                <div><strong>Puasa Senin–Kamis:</strong> Hari dibentangkannya amal manusia kepada Allah; disunahkan berpuasa dengan niat ikhlas.</div>
              ) : null}
              {selectedTags.isFriday ? (
                <div><strong>Sunah Hari Jumat:</strong> Dianjurkan mandi Jumat, membaca Surah Al-Kahfi, memperbanyak shalawat, sedekah, serta berdoa pada waktu mustajab.</div>
              ) : null}
              {!selectedTags.special && !selectedTags.isAyyamulBidh && !selectedTags.isSeninKamis && !selectedTags.isFriday ? (
                <div>Isi hari ini dengan menjaga salat 5 waktu tepat waktu, dzikir pagi-petang, tilawah, dan amal bermanfaat bagi sesama.</div>
              ) : null}
            </div>

            {selectedTags.special?.niat ? (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'var(--primary-soft)' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--primary)', marginBottom: 4 }}>Niat Puasa</div>
                <div className="arabic" style={{ fontSize: 20, color: 'var(--primary)' }}>{selectedTags.special.niat.arabic}</div>
                <div style={{ fontSize: 12, fontStyle: 'italic', marginTop: 4 }}>{selectedTags.special.niat.latin}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{selectedTags.special.niat.meaning}</div>
              </div>
            ) : null}

            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ width: '100%', marginTop: 14 }}
              onClick={() =>
                navigate(
                  `/ai?q=${encodeURIComponent(`Jelaskan keutamaan dan amalan yang dianjurkan pada tanggal ${selectedHijri.formatted} (${selectedGregorianLabel})`)}`,
                )
              }
            >
              <Sparkles size={14} /> Tanya Keutamaan Tanggal Ini ke SIRAJ AI
            </button>
          </div>

          {/* Daily Sunah Checklist */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 15 }}>Checklist Sunah Hari Ini</strong>
              <span className="badge badge-emerald">{sunnahPct}%</span>
            </div>
            <div className="progress-track" style={{ height: 8, marginBottom: 12 }}>
              <div className="progress-fill" style={{ width: `${sunnahPct}%` }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {DAILY_SUNNAH.map((s) => {
                const done = Boolean(checked[s]);
                return (
                  <button
                    key={s}
                    type="button"
                    className={`btn btn-sm ${done ? 'btn-primary' : 'btn-outline'}`}
                    style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                    onClick={() => toggleSunnah(s)}
                  >
                    <CheckCircle2 size={14} /> {s}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Islamic Holidays with Real Countdown */}
      <section className="card" style={{ marginTop: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 19 }}>Agenda Hari Besar Islam Mendatang</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Klik kartu untuk melompat langsung ke tanggalnya di kalender!
            </div>
          </div>
          <span className="badge badge-info">Estimasi Otomatis</span>
        </div>
        <div className="grid-4" style={{ gap: 12 }}>
          {upcomingMilestones.map((ev) => (
            <button
              key={ev.key}
              type="button"
              className="card card-interactive"
              style={{ padding: 14, textAlign: 'left', color: 'inherit' }}
              onClick={() => jumpToDate(ev.date)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className={`badge ${ev.daysAway === 0 ? 'badge-emerald' : 'badge-gold'}`}>
                  {ev.daysAway === 0 ? 'Hari Ini' : `${ev.daysAway} hari lagi`}
                </span>
              </div>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>{ev.label}</div>
              <div style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700, marginTop: 4 }}>{ev.hijri.formatted}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(ev.date)}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Interactive 12 Hijri Months Explorer */}
      <section className="card" style={{ marginTop: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
              <BookOpen size={19} color="var(--primary)" /> Kenali 12 Bulan Hijriah
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Kalender Hijriah berbasis peredaran bulan (Qamariyah, ±29–30 hari/bulan, total 354–355 hari/tahun).
            </div>
          </div>
          <span className="badge badge-gold">
            <Moon size={12} /> 4 Bulan Haram
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {HIJRI_MONTHS_INFO.map((m) => {
            const active = explorerMonth === m.num;
            return (
              <button
                key={m.num}
                type="button"
                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                style={{ borderRadius: 999 }}
                onClick={() => setExplorerMonth(m.num)}
              >
                {m.num}. {m.name} {m.isHaram ? '★' : ''}
              </button>
            );
          })}
        </div>

        <div style={{ padding: 18, borderRadius: 18, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 6 }}>
              <span className="badge badge-emerald">Bulan ke-{activeExplorer.num}</span>
              {activeExplorer.isHaram ? <span className="badge badge-gold">★ Bulan Haram (Dimuliakan)</span> : null}
              {activeExplorer.num === todayHijri.month ? <span className="badge badge-info">Bulan Sekarang</span> : null}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 22 }}>{activeExplorer.name}</h3>
              <span className="arabic" style={{ fontSize: 26, color: 'var(--primary)' }}>{activeExplorer.arabic}</span>
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.6 }}>
              <div><strong>Arti Nama:</strong> {activeExplorer.meaning}</div>
              <div><strong>Peristiwa Penting:</strong> {activeExplorer.highlight}</div>
              <div><strong>Amalan Utama:</strong> {activeExplorer.practices}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              navigate(
                `/ai?q=${encodeURIComponent(`Jelaskan sejarah, keutamaan, dan amalan di bulan ${activeExplorer.name} dalam Islam`)}`,
              )
            }
          >
            <Sparkles size={14} /> Pelajari Bulan {activeExplorer.name}
          </button>
        </div>

        <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 12, background: 'var(--accent-soft)', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', lineHeight: 1.5 }}>
          <Info size={15} style={{ flexShrink: 0 }} />
          <span>
            <strong>Transparansi Metode:</strong> {transparency}.
          </span>
        </div>
      </section>
    </ModulePageShell>
  );
};
