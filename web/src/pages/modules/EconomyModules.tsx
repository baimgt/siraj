import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calculator,
  Check,
  Copy,
  ExternalLink,
  History,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ModulePageShell } from '../../components/ModulePageShell';
import { SirajSession, webApi, WebApiError } from '../../services/api';

const CHART_COLORS = ['#047857', '#c9a227', '#0284c7', '#0f766e', '#6d28d9', '#be123c'];
const SYUBHAT_KEYWORDS = ['gelatin', 'pork', 'lard', 'babi', 'alcohol', 'ethanol', 'mirin', 'rum', 'carmine', 'e120', 'rennet', 'wine'];

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function findSyubhatHints(text: string): string[] {
  const lower = text.toLowerCase();
  return SYUBHAT_KEYWORDS.filter((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
}

export interface ModulePageProps {
  session: SirajSession | null;
  onRequireLogin: (returnTo: string) => void;
}

const LoginGateCard: React.FC<{ text: string; returnTo: string; onRequireLogin: (r: string) => void }> = ({
  text,
  returnTo,
  onRequireLogin,
}) => (
  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, background: 'var(--accent-soft)' }}>
    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{text}</div>
    <button type="button" className="btn btn-primary btn-sm" onClick={() => onRequireLogin(returnTo)}>
      <Lock size={14} /> Masuk Akun
    </button>
  </div>
);

/* ==============================
 * 1. SMART ZAKAT (/modules/zakat)
 * ============================== */
export const ZakatModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [zakatType, setZakatType] = useState<'penghasilan' | 'maal' | 'fitrah' | 'pertanian'>('penghasilan');
  const [amount, setAmount] = useState('12000000');
  const [deduction, setDeduction] = useState('1000000');
  const [peopleCount, setPeopleCount] = useState('4');
  const [irrigation, setIrrigation] = useState<'natural' | 'paid_irrigation'>('natural');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof webApi.calculateZakat>>['data'] | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof webApi.getZakatHistory>>['data']['items']>([]);

  const loadHistory = useCallback(async () => {
    if (!session) return;
    try {
      const res = await webApi.getZakatHistory();
      setHistory(res.data.items);
    } catch {
      // non-blocking
    }
  }, [session]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleCalculate = async () => {
    setErr('');
    if (!session) {
      onRequireLogin('/modules/zakat');
      return;
    }
    setBusy(true);
    const numA = Math.max(0, Number(amount.replace(/[^\d]/g, '')) || 0);
    const numD = Math.max(0, Number(deduction.replace(/[^\d]/g, '')) || 0);
    try {
      const payload =
        zakatType === 'maal'
          ? { zakatType: 'maal', totalAssetsIdr: numA, shortTermDebtIdr: numD, haulReached: true }
          : zakatType === 'fitrah'
            ? { zakatType: 'fitrah', peopleCount: Math.max(1, Number(peopleCount) || 1) }
            : zakatType === 'pertanian'
              ? { zakatType: 'pertanian', harvestKg: numA, cropPricePerKgIdr: Math.max(1000, numD || 10000), irrigationType: irrigation }
              : { zakatType: 'penghasilan', monthlyIncomeIdr: numA, monthlyEssentialExpenseIdr: numD };
      const res = await webApi.calculateZakat(payload);
      setResult(res.data);
      await loadHistory();
    } catch (e) {
      setErr(e instanceof WebApiError ? e.message : 'Gagal menghitung zakat di server.');
    } finally {
      setBusy(false);
    }
  };

  const chartData = result && zakatType !== 'fitrah'
    ? [
        { name: 'Dasar Zakat', value: result.netBaseIdr },
        { name: 'Batas Nisab', value: result.nisabThresholdIdr },
      ]
    : [];

  return (
    <ModulePageShell
      toolKey="zakat"
      title="Smart Zakat Calculator"
      category="Ekonomi & Filantropi"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.95) 0%, rgba(4,120,87,0.9) 55%, rgba(2,132,199,0.88) 100%)"
      icon={Calculator}
      heroStat={{
        label: 'Riwayat Zakat Tersimpan',
        value: `${history.length}x`,
        sub: history[0] ? `Terakhir: ${fmtRp(history[0].zakatAmountIdr)}` : 'Acuan resmi BAZNAS RI (85g emas)',
        actionLabel: session ? 'Lihat di Profil' : undefined,
        actionTo: session ? '/profile?tab=transactions&sub=zakat' : undefined,
      }}
    >
      <div className="module-split-grid">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {([
              ['penghasilan', 'Zakat Penghasilan'],
              ['maal', 'Zakat Maal'],
              ['fitrah', 'Zakat Fitrah'],
              ['pertanian', 'Zakat Pertanian'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${zakatType === key ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  setZakatType(key);
                  setResult(null);
                  if (key === 'maal') {
                    setAmount('150000000');
                    setDeduction('10000000');
                  } else if (key === 'pertanian') {
                    setAmount('1000');
                    setDeduction('12000');
                  } else if (key === 'penghasilan') {
                    setAmount('12000000');
                    setDeduction('1000000');
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {zakatType === 'fitrah' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                Jumlah Jiwa dalam Keluarga
                <input className="input" style={{ marginTop: 6, fontSize: 18, fontWeight: 800 }} type="number" min={1} max={50} value={peopleCount} onChange={(e) => setPeopleCount(e.target.value)} />
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['1', '2', '4', '5', '6'].map((n) => (
                  <button key={n} type="button" className="btn btn-outline btn-sm" onClick={() => setPeopleCount(n)}>
                    {n} Jiwa
                  </button>
                ))}
              </div>
            </div>
          ) : zakatType === 'pertanian' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                Hasil Panen (kg) — Nisab 653 kg
                <input className="input" style={{ marginTop: 6 }} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                Harga Komoditas per kg (Rp)
                <input className="input" style={{ marginTop: 6 }} value={deduction} onChange={(e) => setDeduction(e.target.value)} />
              </label>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                Jenis Pengairan
                <select className="select" style={{ marginTop: 6 }} value={irrigation} onChange={(e) => setIrrigation(e.target.value as typeof irrigation)}>
                  <option value="natural">Tadah Hujan / Alami (10%)</option>
                  <option value="paid_irrigation">Irigasi Berbayar (5%)</option>
                </select>
              </label>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                {zakatType === 'maal' ? 'Total Harta Bersih (Tabungan, Emas, Investasi) — Rp' : 'Penghasilan Bruto per Bulan — Rp'}
                <input className="input" style={{ marginTop: 6, fontSize: 17, fontWeight: 800 }} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(zakatType === 'maal'
                  ? [100_000_000, 150_000_000, 250_000_000, 500_000_000]
                  : [5_000_000, 10_000_000, 15_000_000, 25_000_000]
                ).map((preset) => (
                  <button key={preset} type="button" className="btn btn-outline btn-sm" onClick={() => setAmount(String(preset))}>
                    {fmtRp(preset)}
                  </button>
                ))}
              </div>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                {zakatType === 'maal' ? 'Utang Jatuh Tempo (Rp)' : 'Pengeluaran Pokok / Utang Bulanan (Rp)'}
                <input className="input" style={{ marginTop: 6 }} value={deduction} onChange={(e) => setDeduction(e.target.value.replace(/[^\d]/g, ''))} />
              </label>
            </div>
          )}

          {err ? <div className="badge badge-danger" style={{ padding: 10, borderRadius: 10, width: '100%' }}>{err}</div> : null}

          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleCalculate()} style={{ padding: 13 }}>
            <Calculator size={16} /> {busy ? 'Menghitung di Server...' : session ? 'Hitung & Simpan Zakat' : 'Masuk untuk Hitung & Simpan'}
          </button>

          {/* Lembaga Penyalur Resmi */}
          <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>Lembaga Amil Zakat Resmi (Rekomendasi Penyaluran)</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[
                ['BAZNAS RI', 'https://baznas.go.id'],
                ['LAZISMU', 'https://lazismu.org'],
                ['NU Care LAZISNU', 'https://nucare.id'],
                ['Dompet Dhuafa', 'https://dompetdhuafa.org'],
              ].map(([name, url]) => (
                <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                  {name} <ExternalLink size={12} />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Right sticky result & chart */}
        <div className="module-sticky-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
            {result ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className={`badge ${result.isObligatory ? 'badge-emerald' : 'badge-warning'}`} style={{ width: 'fit-content' }}>
                  {result.isObligatory ? 'WAJIB ZAKAT (Mencapai Nisab)' : 'BELUM WAJIB ZAKAT'}
                </span>
                <div style={{ fontSize: 34, fontWeight: 800, color: 'var(--primary)' }}>
                  {fmtRp(result.zakatAmountIdr)}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Tarif: <strong>{result.rateDescription}</strong> · Nisab: <strong>{fmtRp(result.nisabThresholdIdr)}</strong>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                  {result.explanation}
                </p>
                {chartData.length > 0 ? (
                  <div style={{ height: 180, width: '100%', marginTop: 6 }}>
                    <ResponsiveContainer>
                      <BarChart data={chartData}>
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}jt`} />
                        <Tooltip formatter={(v: number) => fmtRp(v)} />
                        <Bar dataKey="value" radius={[10, 10, 0, 0]}>
                          <Cell fill="#047857" />
                          <Cell fill="#c9a227" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                    <Printer size={13} /> Cetak Hasil
                  </button>
                  <Link to="/sedekah" className="btn btn-gold btn-sm">Salurkan Sedekah →</Link>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '26px 12px', color: 'var(--text-muted)' }}>
                <Calculator size={36} color="var(--primary)" style={{ marginBottom: 8, opacity: 0.7 }} />
                <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>Hasil Perhitungan Zakat Muncul di Sini</div>
                <div style={{ fontSize: 13 }}>Pilih jenis zakat di sebelah kiri dan klik Hitung &amp; Simpan Zakat.</div>
              </div>
            )}
          </div>

          <div className="card">
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <History size={15} /> Riwayat Perhitungan Zakat ({history.length})
            </strong>
            {!session ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Masuk akun agar semua perhitungan tersimpan permanen.</div>
            ) : history.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Belum ada perhitungan zakat tersimpan.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {history.slice(0, 6).map((z) => (
                  <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 12, background: 'var(--bg-soft)' }}>
                    <div>
                      <strong style={{ fontSize: 13, textTransform: 'capitalize' }}>Zakat {z.zakatType}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{new Date(z.createdAt).toLocaleDateString('id-ID')}</div>
                    </div>
                    <strong style={{ color: 'var(--primary)' }}>{fmtRp(z.zakatAmountIdr)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModulePageShell>
  );
};

/* =================================
 * 2. SMART FARAIDH (/modules/faraidh)
 * ================================= */
export const FaraidhModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [estate, setEstate] = useState('120000000');
  const [caseLabel, setCaseLabel] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [chartMode, setChartMode] = useState<'bar' | 'pie'>('pie');
  const [heirs, setHeirs] = useState({
    husband: 0,
    wife: 1,
    father: 1,
    mother: 1,
    sons: 1,
    daughters: 1,
    fullBrothers: 0,
    fullSisters: 0,
  });
  const [result, setResult] = useState<Awaited<ReturnType<typeof webApi.calculateFaraidh>>['data'] | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof webApi.getFaraidhHistory>>['data']['items']>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!session) return;
    try {
      setHistory((await webApi.getFaraidhHistory()).data.items);
    } catch {
      // ignore
    }
  }, [session]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleCalc = async () => {
    setErr('');
    if (!session) {
      onRequireLogin('/modules/faraidh');
      return;
    }
    setBusy(true);
    try {
      const res = await webApi.calculateFaraidh({
        estateAmountIdr: Math.max(10_000, Number(estate.replace(/[^\d]/g, '')) || 0),
        caseLabel: caseLabel.trim() || undefined,
        deceasedGender: gender,
        heirs: {
          ...heirs,
          husband: gender === 'female' ? heirs.husband : 0,
          wife: gender === 'male' ? heirs.wife : 0,
        },
      });
      setResult(res.data);
      await loadHistory();
    } catch (e) {
      setErr(e instanceof WebApiError ? e.message : 'Gagal menghitung faraidh. Periksa susunan ahli waris.');
    } finally {
      setBusy(false);
    }
  };

  const positiveShares = result?.shares.filter((s) => s.totalAmountIdr > 0) ?? [];

  return (
    <ModulePageShell
      toolKey="faraidh"
      title="Smart Faraidh Calculator"
      category="Ekonomi & Filantropi"
      gradient="linear-gradient(135deg, rgba(15,118,110,0.95) 0%, rgba(6,78,59,0.92) 60%, rgba(30,58,138,0.88) 100%)"
      icon={Scale}
      heroStat={{
        label: 'Simulasi Tersimpan',
        value: `${history.length} Kasus`,
        sub: 'Mesin pecahan eksak (Hijab, Asabah, Awl, Radd)',
        actionLabel: session ? 'Rincian di Profil' : undefined,
        actionTo: session ? '/profile?tab=transactions&sub=faraidh' : undefined,
      }}
    >
      <div className="module-split-grid">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-2">
            <label style={{ fontSize: 13, fontWeight: 700 }}>
              Harta Bersih Pewaris (Rp)
              <input className="input" style={{ marginTop: 6, fontSize: 17, fontWeight: 800 }} value={estate} onChange={(e) => setEstate(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
            <label style={{ fontSize: 13, fontWeight: 700 }}>
              Jenis Kelamin Pewaris
              <select className="select" style={{ marginTop: 6 }} value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female')}>
                <option value="male">Laki-laki (Suami / Ayah)</option>
                <option value="female">Perempuan (Istri / Ibu)</option>
              </select>
            </label>
          </div>
          <label style={{ fontSize: 13, fontWeight: 700 }}>
            Label Kasus (Opsional)
            <input className="input" style={{ marginTop: 6 }} value={caseLabel} onChange={(e) => setCaseLabel(e.target.value)} placeholder="Contoh: Simulasi Waris Keluarga Besar" />
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[50_000_000, 120_000_000, 250_000_000, 1_000_000_000].map((v) => (
              <button key={v} type="button" className="btn btn-outline btn-sm" onClick={() => setEstate(String(v))}>
                {fmtRp(v)}
              </button>
            ))}
          </div>

          <strong style={{ fontSize: 13.5, marginTop: 4 }}>Susunan Ahli Waris</strong>
          <div className="grid-2" style={{ gap: 10 }}>
            {([
              gender === 'female' ? ['husband', 'Suami', 1] : ['wife', 'Istri', 4],
              ['father', 'Ayah Kandung', 1],
              ['mother', 'Ibu Kandung', 1],
              ['sons', 'Anak Laki-laki', 20],
              ['daughters', 'Anak Perempuan', 20],
              ['fullBrothers', 'Saudara Laki-laki Kandung', 20],
              ['fullSisters', 'Saudara Perempuan Kandung', 20],
            ] as Array<[keyof typeof heirs, string, number]>).map(([k, label, maxVal]) => (
              <div key={k} style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 30, height: 30 }}
                    onClick={() => setHeirs((p) => ({ ...p, [k]: Math.max(0, p[k] - 1) }))}
                  >
                    −
                  </button>
                  <strong style={{ minWidth: 20, textAlign: 'center' }}>{heirs[k]}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 30, height: 30 }}
                    onClick={() => setHeirs((p) => ({ ...p, [k]: Math.min(maxVal, p[k] + 1) }))}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {err ? <div className="badge badge-danger" style={{ padding: 10, borderRadius: 10, width: '100%' }}>{err}</div> : null}

          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleCalc()} style={{ padding: 13 }}>
            <Scale size={16} /> {busy ? 'Menghitung Pembagian...' : 'Hitung & Simpan Simulasi Faraidh'}
          </button>
        </div>

        <div className="module-sticky-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            {result ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {result.awlApplied ? <span className="badge badge-warning">Awl Diterapkan</span> : null}
                    {result.raddApplied ? <span className="badge badge-info">Radd Diterapkan</span> : null}
                    <span className="badge badge-emerald">Total {fmtRp(result.estateAmountIdr)}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className={`btn btn-sm ${chartMode === 'pie' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setChartMode('pie')}>Pie</button>
                    <button type="button" className={`btn btn-sm ${chartMode === 'bar' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setChartMode('bar')}>Bar</button>
                  </div>
                </div>

                <div style={{ height: 220, width: '100%' }}>
                  <ResponsiveContainer>
                    {chartMode === 'pie' ? (
                      <PieChart>
                        <Pie data={positiveShares} dataKey="totalAmountIdr" nameKey="label" outerRadius={80} innerRadius={42}>
                          {positiveShares.map((s, idx) => (
                            <Cell key={s.heirKey} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: number) => fmtRp(v)} />
                      </PieChart>
                    ) : (
                      <BarChart data={positiveShares}>
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}jt`} />
                        <Tooltip formatter={(v: number) => fmtRp(v)} />
                        <Bar dataKey="totalAmountIdr" radius={[8, 8, 0, 0]}>
                          {positiveShares.map((s, idx) => (
                            <Cell key={s.heirKey} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>

                <div className="table-wrap" style={{ marginTop: 10 }}>
                  <table className="siraj-table">
                    <thead>
                      <tr>
                        <th>Ahli Waris</th>
                        <th>Status</th>
                        <th>Pecahan</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.shares.map((s) => (
                        <tr key={s.heirKey}>
                          <td><strong>{s.label}</strong> ({s.count})</td>
                          <td><span className="badge badge-info">{s.status}</span></td>
                          <td>{s.finalFraction} ({s.percentage}%)</td>
                          <td><strong>{fmtRp(s.totalAmountIdr)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {result.notes?.length ? (
                  <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: 'var(--bg-soft)', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {result.notes.map((n, idx) => <div key={idx}>• {n}</div>)}
                  </div>
                ) : null}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '26px 12px', color: 'var(--text-muted)' }}>
                <Scale size={36} color="var(--primary)" style={{ marginBottom: 8, opacity: 0.7 }} />
                <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>Hasil Simulasi Faraidh Muncul di Sini</div>
                <div style={{ fontSize: 13 }}>Atur jumlah ahli waris lalu klik Hitung &amp; Simpan.</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModulePageShell>
  );
};

/* =====================================
 * 3. SMART ACCOUNTING (/modules/accounting)
 * ===================================== */
export const AccountingModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof webApi.getTransactions>>['data'] | null>(null);
  const [filterType, setFilterType] = useState('all');
  const [type, setType] = useState<'income' | 'expense' | 'debt' | 'receivable'>('income');
  const [category, setCategory] = useState('Usaha / Gaji');
  const [amount, setAmount] = useState('150000');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setData((await webApi.getTransactions(filterType)).data);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal memuat buku besar.' });
    }
  }, [session, filterType]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin('/modules/accounting');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await webApi.createTransaction({
        type,
        category: category.trim() || 'Umum',
        amount: Math.max(1, Number(amount.replace(/[^\d]/g, '')) || 0),
        description: description.trim() || 'Transaksi tercatat',
      });
      setDescription('');
      setMsg({ ok: true, text: 'Transaksi berhasil dicatat ke buku besar immutable!' });
      await load();
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof WebApiError ? e2.message : 'Gagal menyimpan transaksi.' });
    } finally {
      setBusy(false);
    }
  };

  const chartData = data
    ? [
        { name: 'Pemasukan', nilai: data.summary.totalIncomeIdr, color: '#047857' },
        { name: 'Pengeluaran', nilai: data.summary.totalExpenseIdr, color: '#dc2626' },
        { name: 'Utang', nilai: data.summary.outstandingDebtIdr, color: '#d97706' },
        { name: 'Piutang', nilai: data.summary.outstandingReceivableIdr, color: '#0284c7' },
      ]
    : [];

  return (
    <ModulePageShell
      toolKey="accounting"
      title="Smart Accounting Ledger"
      category="Ekonomi & Filantropi"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.95) 0%, rgba(13,148,136,0.9) 100%)"
      icon={Wallet}
      heroStat={{
        label: 'Saldo Kas Saat Ini',
        value: data ? fmtRp(data.summary.balanceIdr) : 'Rp 0',
        sub: data ? `${data.summary.ledgerEntriesCount} entri buku besar immutable` : 'Masuk akun untuk melihat saldo Anda',
      }}
    >
      {!session ? (
        <LoginGateCard
          text="Smart Accounting bersifat privat dengan buku besar anti-hapus (reversal). Masuk untuk mulai mencatat kas Anda."
          returnTo="/modules/accounting"
          onRequireLogin={onRequireLogin}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {data ? (
            <div className="grid-4">
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>SALDO KAS</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>{fmtRp(data.summary.balanceIdr)}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>PEMASUKAN</div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{fmtRp(data.summary.totalIncomeIdr)}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>PENGELUARAN</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--danger)', marginTop: 4 }}>{fmtRp(data.summary.totalExpenseIdr)}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>UTANG / PIUTANG</div>
                <div style={{ fontSize: 15, fontWeight: 800, marginTop: 6 }}>
                  {fmtRp(data.summary.outstandingDebtIdr)} / {fmtRp(data.summary.outstandingReceivableIdr)}
                </div>
              </div>
            </div>
          ) : null}

          <div className="module-split-grid">
            <form onSubmit={(e) => void handleAdd(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Catat Transaksi Baru</h2>
              {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{msg.text}</div> : null}
              <div className="grid-2" style={{ gap: 10 }}>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                  Jenis Transaksi
                  <select className="select" style={{ marginTop: 4 }} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                    <option value="income">Pemasukan</option>
                    <option value="expense">Pengeluaran</option>
                    <option value="debt">Utang</option>
                    <option value="receivable">Piutang</option>
                  </select>
                </label>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                  Kategori
                  <input className="input" style={{ marginTop: 4 }} value={category} onChange={(e) => setCategory(e.target.value)} required />
                </label>
              </div>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Nominal (Rp)
                <input className="input" style={{ marginTop: 4, fontSize: 17, fontWeight: 800 }} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} required />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Keterangan
                <input className="input" style={{ marginTop: 4 }} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Contoh: Pembelian operasional masjid / Gaji" required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Plus size={15} /> {busy ? 'Menyimpan...' : 'Catat ke Buku Besar'}
              </button>
            </form>

            <div className="card">
              <h2 style={{ margin: '0 0 10px', fontSize: 17 }}>Ringkasan Grafik Arus Kas</h2>
              <div style={{ height: 220, width: '100%' }}>
                <ResponsiveContainer>
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(v: number) => fmtRp(v)} />
                    <Bar dataKey="nilai" radius={[8, 8, 0, 0]}>
                      {chartData.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Riwayat Buku Besar (Immutable)</h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['all', 'income', 'expense', 'debt', 'receivable'].map((t) => (
                  <button key={t} type="button" className={`btn btn-sm ${filterType === t ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilterType(t)}>
                    {t === 'all' ? 'Semua' : t}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table className="siraj-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Keterangan</th>
                    <th>Jenis</th>
                    <th>Nominal</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.items ?? []).map((tx) => (
                    <tr key={tx.id}>
                      <td><code>{tx.referenceCode}</code></td>
                      <td><strong>{tx.description}</strong><div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx.category}</div></td>
                      <td><span className="badge badge-gold">{tx.type}</span></td>
                      <td style={{ fontWeight: 800, color: tx.type === 'expense' ? 'var(--danger)' : 'var(--primary)' }}>{fmtRp(tx.amount)}</td>
                      <td><span className={`badge ${tx.status === 'posted' ? 'badge-emerald' : 'badge-warning'}`}>{tx.status}</span></td>
                      <td>
                        {tx.status === 'posted' ? (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => void webApi.reverseTransaction(tx.id, 'Koreksi via SIRAJ Web').then(load)}
                          >
                            <RotateCcw size={12} /> Reversal
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                  {data && data.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>Belum ada transaksi pada filter ini.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </ModulePageShell>
  );
};

/* ================================
 * 4. SMART HALAL (/modules/halal)
 * ================================ */
export const HalalModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [items, setItems] = useState<Awaited<ReturnType<typeof webApi.searchHalal>>['data']['items']>([]);
  const [external, setExternal] = useState<NonNullable<Awaited<ReturnType<typeof webApi.searchHalal>>['data']['externalReferences']>>([]);
  const [reports, setReports] = useState<Awaited<ReturnType<typeof webApi.getMyHalalReports>>['data']>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedCert, setCopiedCert] = useState<string | null>(null);

  const [repProduct, setRepProduct] = useState('');
  const [repCert, setRepCert] = useState('');
  const [repNotes, setRepNotes] = useState('');
  const [repMsg, setRepMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await webApi.searchHalal(q, cat);
      setItems(res.data.items);
      setExternal(res.data.externalReferences ?? []);
      if (session) {
        setReports((await webApi.getMyHalalReports()).data);
      }
    } finally {
      setLoading(false);
    }
  }, [q, cat, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin('/modules/halal');
      return;
    }
    setRepMsg(null);
    try {
      const res = await webApi.reportHalalProduct({
        productName: repProduct.trim(),
        claimedCertificateNumber: repCert.trim() || undefined,
        notes: repNotes.trim(),
      });
      setRepProduct('');
      setRepCert('');
      setRepNotes('');
      setRepMsg({ ok: true, text: res.data.message });
      setReports((await webApi.getMyHalalReports()).data);
    } catch (err) {
      setRepMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal mengirim laporan.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="halal"
      title="Smart Halal Registry"
      category="Ekonomi & Filantropi"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.95) 0%, rgba(161,126,18,0.88) 100%)"
      icon={ShieldCheck}
      heroStat={{
        label: 'Produk Terdaftar',
        value: `${items.length} Produk`,
        sub: session ? `${reports.length} laporan Anda tercatat` : 'BPJPH / MUI (bukan klaim otomatis AI)',
        actionLabel: session ? 'Laporan di Profil' : undefined,
        actionTo: session ? '/profile?tab=transactions&sub=halal' : undefined,
      }}
    >
      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
              <input className="input" style={{ paddingLeft: 38 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama produk, produsen, atau nomor sertifikat (min. 3 huruf untuk Open Food Facts)..." />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['all', 'Makanan', 'Minuman', 'Kosmetik'].map((c) => (
                <button key={c} type="button" className={`btn btn-sm ${cat === c ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCat(c)}>
                  {c === 'all' ? 'Semua Kategori' : c}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="card" style={{ textAlign: 'center', padding: 32 }}>Memuat registri halal...</div>
          ) : (
            items.map((h) => {
              const isOpen = selected === h.certificateNumber;
              return (
                <div key={h.certificateNumber} className="card card-interactive" onClick={() => setSelected(isOpen ? null : h.certificateNumber)} style={{ borderColor: isOpen ? 'var(--primary)' : undefined }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ fontSize: 16 }}>{h.productName}</strong>
                    <span className="badge badge-emerald">{h.certificationStatus.toUpperCase()}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    {h.certificateNumber} · {h.producer} · {h.category}
                  </div>
                  {isOpen ? (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                      <div><strong>Penerbit:</strong> {h.issuingAuthority}</div>
                      <div><strong>Berlaku hingga:</strong> {new Date(h.validUntil).toLocaleDateString('id-ID')}</div>
                      {h.ingredients?.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          <strong>Komposisi:</strong>
                          {h.ingredients.map((i) => <span key={i} className="badge badge-info">{i}</span>)}
                        </div>
                      ) : null}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void navigator.clipboard?.writeText(h.certificateNumber);
                            setCopiedCert(h.certificateNumber);
                            setTimeout(() => setCopiedCert(null), 1500);
                          }}
                        >
                          {copiedCert === h.certificateNumber ? <Check size={13} /> : <Copy size={13} />} Salin Sertifikat
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRepProduct(h.productName);
                            setRepCert(h.certificateNumber);
                          }}
                        >
                          Laporkan Verifikasi Ulang
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}

          {external.length > 0 ? (
            <div className="card" style={{ background: 'var(--bg-soft)' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, color: 'var(--accent)' }}>
                <ShieldAlert size={16} /> Referensi Komposisi Open Food Facts (BUKAN Sertifikat Halal!)
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {external.map((p) => {
                  const hints = findSyubhatHints(p.ingredientsText);
                  return (
                    <div key={p.barcode || p.productName} style={{ padding: 12, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong>{p.productName} ({p.brand})</strong>
                        {hints.length > 0 ? (
                          <span className="badge badge-warning">Cek bahan: {hints.join(', ')}</span>
                        ) : (
                          <span className="badge badge-info">Tidak ada kata kunci kritis</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{p.ingredientsText}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{p.source}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="module-sticky-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={(e) => void handleReport(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Ajukan Verifikasi / Lapor Produk</h2>
            {repMsg ? <div className={`badge ${repMsg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{repMsg.text}</div> : null}
            <input className="input" required value={repProduct} onChange={(e) => setRepProduct(e.target.value)} placeholder="Nama produk yang ingin diverifikasi" />
            <input className="input" value={repCert} onChange={(e) => setRepCert(e.target.value)} placeholder="No. sertifikat di kemasan (opsional)" />
            <textarea className="textarea" rows={3} required minLength={8} value={repNotes} onChange={(e) => setRepNotes(e.target.value)} placeholder="Tuliskan komposisi atau hal yang perlu dicek silang BPJPH/MUI..." />
            <button type="submit" className="btn btn-primary">{session ? 'Kirim Laporan' : 'Masuk untuk Melapor'}</button>
          </form>

          {session && reports.length > 0 ? (
            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Riwayat Laporan Saya ({reports.length})</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {reports.slice(0, 6).map((r) => (
                  <div key={r.id} style={{ padding: 10, borderRadius: 12, background: 'var(--bg-soft)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{r.productName}</strong>
                      <span className="badge badge-info">{r.reviewStatus}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>{r.notes}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </ModulePageShell>
  );
};

/* ==========================================
 * 5. SMART MUSLIM FINANCE (/modules/finance)
 * ========================================== */
export const MuslimFinanceModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [edu, setEdu] = useState<Awaited<ReturnType<typeof webApi.getMuslimFinanceEducation>>['data'] | null>(null);
  const [goals, setGoals] = useState<Awaited<ReturnType<typeof webApi.getFinanceGoals>>['data']>([]);
  const [title, setTitle] = useState('Tabungan Umrah');
  const [target, setTarget] = useState('35000000');
  const [saved, setSaved] = useState('5000000');
  const [months, setMonths] = useState('24');
  const [sim, setSim] = useState<Awaited<ReturnType<typeof webApi.simulateFinanceGoal>>['data'] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setEdu((await webApi.getMuslimFinanceEducation()).data);
      if (session) setGoals((await webApi.getFinanceGoals()).data);
    } catch {
      // ignore
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const remaining = useMemo(() => {
    const t = Math.max(0, Number(target.replace(/[^\d]/g, '')) || 0);
    const s = Math.max(0, Number(saved.replace(/[^\d]/g, '')) || 0);
    return Math.max(0, t - s);
  }, [target, saved]);

  const handleSim = async () => {
    setMsg(null);
    const res = await webApi.simulateFinanceGoal({
      title: title.trim() || 'Target Syariah',
      targetAmountIdr: Math.max(10_000, Number(target.replace(/[^\d]/g, '')) || 0),
      savedAmountIdr: Math.max(0, Number(saved.replace(/[^\d]/g, '')) || 0),
      targetMonths: Math.max(1, Number(months) || 12),
    });
    setSim(res.data);
  };

  const handleSave = async () => {
    if (!session) {
      onRequireLogin('/modules/finance');
      return;
    }
    try {
      await webApi.saveFinanceGoal({
        title: title.trim() || 'Target Syariah',
        targetAmountIdr: Math.max(10_000, Number(target.replace(/[^\d]/g, '')) || 0),
        savedAmountIdr: Math.max(0, Number(saved.replace(/[^\d]/g, '')) || 0),
        targetMonths: Math.max(1, Number(months) || 12),
      });
      setMsg({ ok: true, text: 'Target keuangan syariah berhasil disimpan!' });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal menyimpan target.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="finance"
      title="Smart Muslim Finance"
      category="Ekonomi & Filantropi"
      gradient="linear-gradient(135deg, rgba(2,132,199,0.92) 0%, rgba(4,120,87,0.92) 100%)"
      icon={Target}
      heroStat={{
        label: 'Target Keuangan Aktif',
        value: `${goals.length} Target`,
        sub: `Kekurangan simulasi: ${fmtRp(remaining)}`,
        actionLabel: session ? 'Kelola di Profil' : undefined,
        actionTo: session ? '/profile?tab=transactions&sub=finance' : undefined,
      }}
    >
      <div className="module-split-grid">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Simulasi Target Tabungan Halal</h2>
          {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{msg.text}</div> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['Tabungan Umrah', '35000000', '24'],
              ['Dana Darurat Halal', '20000000', '12'],
              ['DP Rumah Syariah', '100000000', '36'],
              ['Pendidikan Anak', '50000000', '48'],
            ].map(([n, t, m]) => (
              <button key={n} type="button" className="btn btn-outline btn-sm" onClick={() => { setTitle(n); setTarget(t); setMonths(m); }}>
                {n}
              </button>
            ))}
          </div>
          <label style={{ fontSize: 13, fontWeight: 700 }}>
            Nama Tujuan
            <input className="input" style={{ marginTop: 6 }} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="grid-3" style={{ gap: 10 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Target (Rp)
              <input className="input" style={{ marginTop: 4 }} value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Terkumpul (Rp)
              <input className="input" style={{ marginTop: 4 }} value={saved} onChange={(e) => setSaved(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Durasi (Bulan)
              <input className="input" style={{ marginTop: 4 }} type="number" min={1} value={months} onChange={(e) => setMonths(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => void handleSim()}>Hitung Simulasi</button>
            <button type="button" className="btn btn-gold" onClick={() => void handleSave()}>Simpan Target ke Akun</button>
          </div>

          {sim ? (
            <div className="card" style={{ background: 'var(--primary-soft)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>REKOMENDASI TABUNGAN BULANAN</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>{fmtRp(sim.recommendedMonthlyIdr)} / bulan</div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>{sim.syariahNote}</p>
            </div>
          ) : null}

          <div style={{ marginTop: 6 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Target Tersimpan Saya ({goals.length})</h3>
            {goals.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Belum ada target keuangan tersimpan.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {goals.map((g) => (
                  <div key={g.id} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{g.title}</strong>
                      <span className="badge badge-emerald">{g.progressPercent}%</span>
                    </div>
                    <div className="progress-track" style={{ margin: '8px 0' }}>
                      <div className="progress-fill" style={{ width: `${g.progressPercent}%` }} />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {fmtRp(g.savedAmountIdr)} / {fmtRp(g.targetAmountIdr)} · {g.targetMonths} bln · Saran: <strong>{fmtRp(g.recommendedMonthlyIdr)}/bln</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Edukasi Akad Keuangan Syariah</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(edu?.akads ?? []).map((a) => (
              <div key={a.name} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                <span className="badge badge-gold" style={{ marginBottom: 6 }}>Akad Syariah</span>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{a.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{a.principle}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}><strong>Contoh:</strong> {a.useCase}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModulePageShell>
  );
};
