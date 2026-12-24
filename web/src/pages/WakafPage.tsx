import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  HeartPulse,
  Info,
  Landmark,
  Lock,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { SirajSession, webApi, WebApiError } from '../services/api';
import { QrisDisplayCard } from '../components/QrisDisplayCard';

interface Props {
  session: SirajSession | null;
  onRequireLogin: (returnTo: string) => void;
}

type WakafProjectItem = Awaited<ReturnType<typeof webApi.getWakafProjects>>['data'][number];
type WakafDetail = Awaited<ReturnType<typeof webApi.getWakafProjectDetail>>['data'];
type WakafHistoryItem = Awaited<ReturnType<typeof webApi.getWakafHistory>>['data'][number];

const WAKAF_PRESETS = [50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000];
const ALLOC_COLORS = ['#047857', '#c9a227', '#0284c7', '#0f766e'];

const TYPE_META: Record<
  string,
  { label: string; gradient: string; icon: React.ComponentType<{ size?: number; color?: string }> }
> = {
  wakaf_kesehatan: {
    label: 'Wakaf Kesehatan',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #0f766e 58%, #0284c7 100%)',
    icon: HeartPulse,
  },
  wakaf_produktif: {
    label: 'Wakaf Produktif',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #a17e12 100%)',
    icon: Sun,
  },
  wakaf_pendidikan: {
    label: 'Wakaf Pendidikan',
    gradient: 'linear-gradient(135deg, #1e3a5f 0%, #047857 60%, #c9a227 100%)',
    icon: Landmark,
  },
};

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function fmtCountdown(iso: string | null, nowMs: number): string {
  if (!iso) return '';
  const diff = new Date(iso).getTime() - nowMs;
  if (diff <= 0) return 'Waktu habis';
  const m = Math.floor(diff / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function badgeStatus(st: string) {
  switch (st) {
    case 'verified_paid':
      return { cls: 'badge-emerald', label: 'TERVERIFIKASI' };
    case 'pending':
      return { cls: 'badge-warning', label: 'MENUNGGU PEMBAYARAN' };
    case 'expired':
      return { cls: 'badge-danger', label: 'KEDALUWARSA' };
    default:
      return { cls: 'badge-danger', label: st.toUpperCase() };
  }
}

export const WakafPage: React.FC<Props> = ({ session, onRequireLogin }) => {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<WakafProjectItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [detail, setDetail] = useState<WakafDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [tab, setTab] = useState<'story' | 'allocation' | 'updates' | 'wakifs'>('story');

  const [myHistory, setMyHistory] = useState<WakafHistoryItem[]>([]);

  // Form / payment state
  const [flowStep, setFlowStep] = useState<'form' | 'payment' | 'success'>('form');
  const [amountInput, setAmountInput] = useState('100000');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [ikrarAccepted, setIkrarAccepted] = useState(true);
  const [wakifDoa, setWakifDoa] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState('');

  const [invoice, setInvoice] = useState<{
    id: string;
    wakafReference: string;
    paymentProvider: 'webhook' | 'shopeepay_gateway' | 'qris_static';
    projectTitle: string;
    baseAmountIdr: number;
    uniqueCode: number;
    amountIdr: number;
    paymentStatus: string;
    certificateEligible: boolean;
    qrisUrl: string | null;
    qrisPayload?: string | null;
    merchantName?: string | null;
    paymentExpiresAt: string | null;
    paymentInstruction: string;
    providerIssuer?: string | null;
    paidAt?: string | null;
    statusMessage?: string;
  } | null>(null);

  const [checking, setChecking] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const numericAmount = useMemo(
    () => Math.max(0, Number(amountInput.replace(/[^\d]/g, '')) || 0),
    [amountInput],
  );

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const loadProjects = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const res = await webApi.getWakafProjects();
      setProjects(res.data);
    } catch (err) {
      setListError(err instanceof WebApiError ? err.message : 'Gagal memuat daftar proyek wakaf.');
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadDetail = useCallback(
    async (projectSlug: string) => {
      setDetailLoading(true);
      setDetailError('');
      try {
        const res = await webApi.getWakafProjectDetail(projectSlug);
        setDetail(res.data);
        if (session) {
          const hist = await webApi.getWakafHistory();
          setMyHistory(hist.data.filter((w) => w.projectTitle === res.data.title));
        } else {
          setMyHistory([]);
        }
      } catch (err) {
        setDetailError(err instanceof WebApiError ? err.message : 'Proyek wakaf tidak ditemukan.');
        setDetail(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [session],
  );

  useEffect(() => {
    if (!slug) {
      void loadProjects();
    } else {
      setFlowStep('form');
      setInvoice(null);
      setTab('story');
      setFormErr('');
      void loadDetail(slug);
    }
  }, [slug, loadProjects, loadDetail]);

  useEffect(() => {
    if (flowStep !== 'payment' || !invoice?.paymentExpiresAt) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [flowStep, invoice?.paymentExpiresAt]);

  const handleCheckPayment = useCallback(
    async (silent = false) => {
      if (!invoice) return;
      if (!silent) setChecking(true);
      try {
        const res = await webApi.checkWakafPayment(invoice.id);
        setInvoice((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: res.data.paymentStatus,
                providerIssuer: res.data.providerIssuer ?? prev.providerIssuer,
                paidAt: res.data.paidAt ?? prev.paidAt,
                statusMessage: res.data.message,
              }
            : prev,
        );
        if (res.data.paid) {
          setFlowStep('success');
          if (slug) void loadDetail(slug);
        } else if (res.data.paymentStatus === 'expired' && slug) {
          void loadDetail(slug);
        }
      } catch (err) {
        if (!silent) {
          setInvoice((prev) =>
            prev
              ? {
                  ...prev,
                  statusMessage:
                    err instanceof WebApiError ? err.message : 'Gagal memeriksa status pembayaran wakaf.',
                }
              : prev,
          );
        }
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [invoice, slug, loadDetail],
  );

  useEffect(() => {
    if (
      flowStep !== 'payment' ||
      !invoice ||
      invoice.paymentStatus !== 'pending' ||
      !(
        invoice.paymentProvider === 'shopeepay_gateway' ||
        (invoice.paymentProvider === 'qris_static' && detail?.paymentChannelInfo.qrisInstantAvailable)
      )
    ) {
      return;
    }
    const timer = setInterval(() => void handleCheckPayment(true), 10_000);
    return () => clearInterval(timer);
  }, [flowStep, invoice, detail, handleCheckPayment]);

  const handleSubmitWakaf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!session) {
      onRequireLogin(`/wakaf/${detail.slug}`);
      return;
    }
    setFormErr('');
    if (numericAmount < 10_000) {
      setFormErr('Nominal wakaf uang minimal Rp 10.000.');
      return;
    }
    if (!ikrarAccepted) {
      setFormErr('Centang pernyataan ikrar wakaf uang sebelum melanjutkan.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await webApi.contributeWakaf({
        projectSlug: detail.slug,
        amountIdr: numericAmount,
        isAnonymous,
        wakifDoa: wakifDoa.trim() || undefined,
      });
      setInvoice({
        id: res.data.id,
        wakafReference: res.data.wakafReference,
        paymentProvider: res.data.paymentProvider ?? 'webhook',
        projectTitle: res.data.projectTitle,
        baseAmountIdr: res.data.baseAmountIdr ?? numericAmount,
        uniqueCode: res.data.uniqueCode ?? 0,
        amountIdr: res.data.amountIdr ?? numericAmount,
        paymentStatus: res.data.paymentStatus,
        certificateEligible: Boolean(res.data.certificateEligible),
        qrisUrl: res.data.qrisUrl ?? null,
        qrisPayload: res.data.qrisPayload ?? null,
        merchantName: res.data.merchantName ?? null,
        paymentExpiresAt: res.data.paymentExpiresAt ?? null,
        paymentInstruction:
          res.data.paymentInstruction ||
          'Ikrar wakaf tersimpan aman. Selesaikan pembayaran setelah kanal QRIS otomatis aktif.',
      });
      setFlowStep('payment');
      setWakifDoa('');
      void loadDetail(detail.slug);
    } catch (err) {
      setFormErr(err instanceof WebApiError ? err.message : 'Gagal mencatat kontribusi wakaf.');
    } finally {
      setSubmitting(false);
    }
  };

  const openExistingWakaf = (w: WakafHistoryItem) => {
    setInvoice({
      id: w.id,
      wakafReference: w.wakafReference,
      paymentProvider: w.paymentProvider ?? 'webhook',
      projectTitle: w.projectTitle,
      baseAmountIdr: w.baseAmountIdr ?? w.amountIdr,
      uniqueCode: w.uniqueCode ?? 0,
      amountIdr: w.amountIdr,
      paymentStatus: w.paymentStatus,
      certificateEligible: w.certificateEligible,
      qrisUrl: w.qrisUrl ?? null,
      qrisPayload: w.qrisPayload ?? null,
      paymentExpiresAt: w.paymentExpiresAt ?? null,
      paymentInstruction:
        w.paymentProvider === 'shopeepay_gateway'
          ? `Scan QRIS ShopeePay dengan nominal TEPAT ${fmtRp(w.amountIdr)}.`
          : w.paymentProvider === 'qris_static'
            ? `Scan QRIS Dinamis dengan nominal TEPAT ${fmtRp(w.amountIdr)}. Verifikasi otomatis menunggu server gateway ShopeePay terhubung.`
            : 'Referensi wakaf tersimpan aman di Profil Anda. Kanal QRIS pembayaran otomatis sedang menunggu aktivasi.',
      providerIssuer: w.providerIssuer,
      paidAt: w.paidAt,
    });
    setFlowStep(w.paymentStatus === 'verified_paid' ? 'success' : 'payment');
  };

  // === LISTING VIEW (/wakaf) ===
  if (!slug) {
    const totalVerified = projects.reduce((s, p) => s + p.collectedAmountIdr, 0);
    const totalWakifs = projects.reduce((s, p) => s + (p.verifiedCount ?? 0), 0);
    const qrisActiveAny = projects.some((p) => p.paymentGatewayActive || p.qrisStaticAvailable);

    return (
      <div className="app-container" style={{ marginTop: 20, paddingBottom: 56 }}>
        <section className="hero animate-fade-up" style={{ padding: 36, marginTop: 0 }}>
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexWrap: 'wrap', gap: 28, justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ maxWidth: 660 }}>
              <div className="hero-chip">
                <Landmark size={13} /> Smart Wakaf Produktif · Terdaftar BWI
              </div>
              <h1 style={{ fontSize: 'clamp(26px, 3.6vw, 40px)', marginTop: 14 }}>
                Amal Jariyah Abadi yang Terus Mengalir Manfaatnya
              </h1>
              <p>
                Berbeda dari sedekah konsumtif, pokok wakaf dijaga utuh dan dikelola nazhir resmi BWI untuk
                membangun aset produktif seperti klinik kesehatan &amp; sumur air bersih tenaga surya.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
                <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '7px 12px' }}>
                  <ShieldCheck size={13} /> 100% Data Nyata MongoDB
                </span>
                <span
                  className="badge"
                  style={{
                    background: qrisActiveAny ? 'rgba(16,185,129,0.34)' : 'rgba(242,208,107,0.22)',
                    color: '#fff',
                    padding: '7px 12px',
                  }}
                >
                  <QrCode size={13} /> {qrisActiveAny ? 'QRIS ShopeePay Aktif' : 'Kanal QRIS Menunggu Aktivasi'}
                </span>
              </div>
            </div>

            <div className="prayer-glass" style={{ minWidth: 260 }}>
              <div style={{ fontSize: 11.5, color: '#f2d06b', fontWeight: 800, letterSpacing: '0.06em' }}>
                TOTAL WAKAF TERVERIFIKASI
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{fmtRp(totalVerified)}</div>
              <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>
                Dari <strong>{totalWakifs}</strong> wakif terverifikasi
              </div>
              <div style={{ marginTop: 14 }}>
                <Link to="/profile?tab=transactions&sub=wakaf" className="btn btn-gold btn-sm" style={{ width: '100%' }}>
                  <Wallet size={13} /> Riwayat Wakaf Saya
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Cara Berwakaf */}
        <section className="card" style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Info size={18} color="var(--primary)" />
            <h2 style={{ margin: 0, fontSize: 17 }}>Apa Beda Wakaf &amp; Cara Berwakaf di SIRAJ?</h2>
          </div>
          <div className="grid-4" style={{ gap: 12 }}>
            {[
              { s: '1', t: 'Pilih Aset Produktif', d: 'Baca cerita lengkap proyek, jenis akad, nomor registrasi nazhir BWI, dan rencana alokasi dana.' },
              { s: '2', t: 'Ikrar & Nominal', d: 'Tentukan nominal (min. Rp 10.000; ≥ Rp 1.000.000 layak Sertifikat Wakaf Uang) & centang ikrar wakaf.' },
              { s: '3', t: 'Bayar via QRIS', d: 'Scan QRIS ShopeePay / buka tautan pembayaran resmi sesuai nominal tepat termasuk kode unik.' },
              { s: '4', t: 'Tercatat Abadi', d: 'Referensi wakaf tersimpan permanen di Profil lengkap dengan kwitansi & status kelayakan sertifikat.' },
            ].map((i) => (
              <div key={i.s} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                <span className="badge badge-gold" style={{ marginBottom: 8 }}>Langkah {i.s}</span>
                <div style={{ fontWeight: 800, fontSize: 14.5 }}>{i.t}</div>
                <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{i.d}</p>
              </div>
            ))}
          </div>
        </section>

        {listError ? (
          <div className="card" style={{ marginTop: 18, background: 'var(--danger-soft)', color: 'var(--danger)', fontWeight: 700 }}>
            {listError}
          </div>
        ) : null}

        {listLoading ? (
          <div className="card" style={{ marginTop: 18, textAlign: 'center', padding: 40 }}>
            <span className="typing-dots"><span /><span /><span /></span>
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>Memuat proyek wakaf produktif...</p>
          </div>
        ) : (
          <div className="grid-2" style={{ marginTop: 22 }}>
            {projects.map((w) => {
              const meta = TYPE_META[w.wakafType] || TYPE_META.wakaf_produktif;
              const Icon = meta.icon;
              return (
                <article
                  key={w.slug}
                  className="card card-interactive"
                  style={{ padding: 0, display: 'flex', flexDirection: 'column' }}
                  onClick={() => navigate(`/wakaf/${w.slug}`)}
                >
                  <div
                    style={{
                      background: meta.gradient,
                      padding: '24px 22px',
                      color: '#fff',
                      position: 'relative',
                      minHeight: 145,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ position: 'absolute', right: -10, bottom: -14, opacity: 0.17, pointerEvents: 'none' }}>
                      <Icon size={120} color="#fff" />
                    </div>
                    <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>{meta.label}</span>
                      <span className="badge" style={{ background: 'rgba(0,0,0,0.3)', color: '#f8e4a3' }}>
                        <BadgeCheck size={12} /> {w.bwiRegistrationNumber}
                      </span>
                    </div>
                    <div style={{ position: 'relative', zIndex: 1, fontSize: 12, fontWeight: 700, display: 'flex', gap: 6, alignItems: 'center' }}>
                      <MapPin size={13} /> {w.location || 'Indonesia'} · {w.akadType || 'Wakaf Uang'}
                    </div>
                  </div>
                  <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)' }}>{w.nazhirName}</div>
                    <h3 style={{ margin: 0, fontSize: 19, lineHeight: 1.3 }}>{w.title}</h3>
                    <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6, flex: 1 }}>
                      {w.summary}
                    </p>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                        <strong style={{ color: 'var(--primary)' }}>{fmtRp(w.collectedAmountIdr)}</strong>
                        <span style={{ color: 'var(--text-muted)' }}>Target {fmtRp(w.targetAmountIdr)}</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${w.progressPercent}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                        <span><strong>{w.verifiedCount ?? 0}</strong> wakif terverifikasi</span>
                        <span><strong>{w.progressPercent}%</strong> tercapai</span>
                      </div>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" style={{ width: '100%', marginTop: 4 }}>
                      Lihat Detail &amp; Berwakaf <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // === DETAIL VIEW (/wakaf/:slug) ===
  if (detailLoading) {
    return (
      <div className="app-container" style={{ marginTop: 40, paddingBottom: 60 }}>
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <span className="typing-dots"><span /><span /><span /></span>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Memuat detail proyek wakaf...</p>
        </div>
      </div>
    );
  }

  if (detailError || !detail) {
    return (
      <div className="app-container" style={{ marginTop: 40, maxWidth: 560 }}>
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <h2>Proyek Wakaf Tidak Ditemukan</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{detailError}</p>
          <Link to="/wakaf" className="btn btn-primary">
            <ArrowLeft size={15} /> Kembali ke Smart Wakaf
          </Link>
        </div>
      </div>
    );
  }

  const meta = TYPE_META[detail.wakafType] || TYPE_META.wakaf_produktif;
  const Icon = meta.icon;
  const shareUrl = `${window.location.origin}/wakaf/${detail.slug}`;
  const countdownText = invoice?.paymentExpiresAt ? fmtCountdown(invoice.paymentExpiresAt, nowMs) : '';

  return (
    <div className="app-container" style={{ marginTop: 18, paddingBottom: 60 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <Link to="/wakaf" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Semua Proyek Wakaf
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void copyText(shareUrl, 'share')}>
            {copiedKey === 'share' ? <Check size={14} /> : <Share2 size={14} />}
            {copiedKey === 'share' ? 'Link Disalin!' : 'Bagikan'}
          </button>
          <Link to="/profile?tab=transactions&sub=wakaf" className="btn btn-outline btn-sm">
            <Wallet size={14} /> Riwayat Wakaf
          </Link>
        </div>
      </div>

      <div className="sedekah-detail-grid">
        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <article className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ background: meta.gradient, padding: '32px 28px', color: '#fff', position: 'relative' }}>
              <div style={{ position: 'absolute', right: -12, bottom: -16, opacity: 0.16, pointerEvents: 'none' }}>
                <Icon size={160} color="#fff" />
              </div>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>{meta.label}</span>
                <span className="badge" style={{ background: 'rgba(16,185,129,0.34)', color: '#ecfdf5' }}>
                  <BadgeCheck size={12} /> Nazhir BWI: {detail.bwiRegistrationNumber}
                </span>
                <span className="badge" style={{ background: 'rgba(0,0,0,0.28)', color: '#f8e4a3' }}>
                  <MapPin size={12} /> {detail.location}
                </span>
              </div>
              <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(22px, 3vw, 30px)', lineHeight: 1.2, position: 'relative', zIndex: 1 }}>
                {detail.title}
              </h1>
              <p style={{ margin: 0, fontSize: 14.5, color: 'rgba(255,255,255,0.9)', lineHeight: 1.55, position: 'relative', zIndex: 1 }}>
                {detail.summary}
              </p>
            </div>

            <div style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>
                    {fmtRp(detail.collectedAmountIdr)}
                  </span>{' '}
                  <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                    terkumpul dari target <strong>{fmtRp(detail.targetAmountIdr)}</strong>
                  </span>
                </div>
                <span className="badge badge-gold">{detail.progressPercent}% Tercapai</span>
              </div>
              <div className="progress-track" style={{ height: 11, margin: '12px 0 16px' }}>
                <div className="progress-fill" style={{ width: `${detail.progressPercent}%` }} />
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>WAKIF</div>
                  <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{detail.verifiedCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Terverifikasi</div>
                </div>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>MENUNGGU BAYAR</div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: 'var(--warning)' }}>{fmtRp(detail.pendingAmountIdr)}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{detail.pendingCount} catatan</div>
                </div>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>AKAD WAKAF</div>
                  <div style={{ fontSize: 13, fontWeight: 800, marginTop: 5, color: 'var(--primary)' }}>{detail.akadType}</div>
                </div>
              </div>
            </div>
          </article>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              { id: 'story', label: 'Cerita & Manfaat', icon: FileText },
              { id: 'allocation', label: 'Rencana Dana & Akad', icon: Wallet },
              { id: 'updates', label: `Kabar (${detail.progressUpdates.length})`, icon: Sparkles },
              { id: 'wakifs', label: `Wakif & Doa (${detail.recentWakifs.length})`, icon: Users },
            ].map(({ id, label, icon: TIcon }) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-outline'}`}
                style={{ borderRadius: 999 }}
                onClick={() => setTab(id as typeof tab)}
              >
                <TIcon size={14} /> {label}
              </button>
            ))}
          </div>

          {tab === 'story' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h2 style={{ margin: '0 0 10px', fontSize: 19 }}>Cerita &amp; Manfaat Jangka Panjang</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14.5, lineHeight: 1.75, color: 'var(--text-secondary)' }}>
                  {detail.story.split('\n\n').map((p, i) => <p key={i} style={{ margin: 0 }}>{p}</p>)}
                </div>
              </div>
              <div className="card" style={{ background: 'var(--primary-soft)', padding: 16 }}>
                <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: 4 }}>Penerima Manfaat (Mauquf ‘Alaih)</strong>
                <div style={{ fontSize: 14 }}>{detail.beneficiaryInfo || detail.summary}</div>
                {detail.expectedImpact ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                    Dampak berkelanjutan: {detail.expectedImpact}
                  </div>
                ) : null}
              </div>
              {detail.impactExamples.length > 0 ? (
                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Kontribusi Wakaf &amp; Kelayakan Sertifikat</h3>
                  <div className="grid-2" style={{ gap: 10 }}>
                    {detail.impactExamples.map((ex) => (
                      <button
                        key={ex.amountIdr}
                        type="button"
                        className="card card-interactive"
                        style={{ padding: 14, textAlign: 'left' }}
                        onClick={() => {
                          setAmountInput(String(ex.amountIdr));
                          setFlowStep('form');
                        }}
                      >
                        <div style={{ fontWeight: 800, color: 'var(--primary)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{fmtRp(ex.amountIdr)}</span>
                          {ex.amountIdr >= 1_000_000 ? <span className="badge badge-gold"><Award size={11} /> SWU</span> : null}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{ex.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'allocation' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>Rencana Penggunaan Dana Wakaf</h2>
              {detail.fundAllocation.map((pos, idx) => (
                <div key={pos.label} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong>{pos.label}</strong>
                    <span className="badge badge-gold">{pos.percentage}%</span>
                  </div>
                  <div className="progress-track" style={{ height: 8, marginBottom: 6 }}>
                    <div style={{ width: `${pos.percentage}%`, height: '100%', borderRadius: 999, background: ALLOC_COLORS[idx % ALLOC_COLORS.length] }} />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{pos.description}</div>
                </div>
              ))}
              <div style={{ padding: 14, borderRadius: 14, background: 'var(--accent-soft)', fontSize: 12.5, lineHeight: 1.6 }}>
                <strong>Nazhir Pengelola:</strong> {detail.nazhirName} ({detail.bwiRegistrationNumber}) · <strong>Akad:</strong> {detail.akadType}
              </div>
            </div>
          ) : null}

          {tab === 'updates' ? (
            <div className="card">
              <h2 style={{ margin: '0 0 12px', fontSize: 19 }}>Kabar Realisasi Proyek</h2>
              {detail.progressUpdates.length === 0 ? (
                <div style={{ padding: 24, borderRadius: 16, background: 'var(--bg-soft)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Belum ada kabar realisasi pembangunan. Data proyek ini 100% nyata tanpa angka atau laporan simulasi.
                </div>
              ) : (
                detail.progressUpdates.map((u, i) => (
                  <div key={i} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', borderLeft: '4px solid var(--accent)', marginBottom: 8 }}>
                    {u}
                  </div>
                ))
              )}
            </div>
          ) : null}

          {tab === 'wakifs' ? (
            <div className="card">
              <h2 style={{ margin: '0 0 12px', fontSize: 19 }}>Daftar Wakif &amp; Doa Terverifikasi</h2>
              {detail.recentWakifs.length === 0 ? (
                <div style={{ padding: 24, borderRadius: 16, background: 'var(--bg-soft)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Jadilah wakif pertama yang tercatat pada proyek wakaf produktif ini.
                </div>
              ) : (
                detail.recentWakifs.map((w) => (
                  <div key={w.id} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)', marginBottom: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <div>
                        <strong>{w.wakifName}</strong>{' '}
                        {w.certificateEligible ? <span className="badge badge-gold">Layak SWU</span> : null}
                      </div>
                      <strong style={{ color: 'var(--primary)' }}>{fmtRp(w.amountIdr)}</strong>
                    </div>
                    {w.wakifDoa ? (
                      <div style={{ fontSize: 12.5, fontStyle: 'italic', color: 'var(--text-secondary)', marginTop: 6 }}>
                        “{w.wakifDoa}”
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>

        {/* RIGHT STICKY PANEL */}
        <div className="sedekah-sticky-panel">
          {flowStep === 'form' ? (
            <form onSubmit={(e) => void handleSubmitWakaf(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <span className="badge badge-gold" style={{ marginBottom: 8 }}>
                  <Landmark size={12} /> Ikrar Wakaf Uang
                </span>
                <h2 style={{ margin: 0, fontSize: 19 }}>Pilih Nominal Wakaf</h2>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {WAKAF_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`btn btn-sm ${numericAmount === amt ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setAmountInput(String(amt))}
                  >
                    {fmtRp(amt)}
                  </button>
                ))}
              </div>

              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Nominal Wakaf (Rp, min. 10.000)
                <input
                  className="input"
                  style={{ marginTop: 6, fontSize: 17, fontWeight: 800 }}
                  inputMode="numeric"
                  value={numericAmount > 0 ? numericAmount.toLocaleString('id-ID') : ''}
                  onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
                />
              </label>

              <div
                style={{
                  padding: 11,
                  borderRadius: 12,
                  background: numericAmount >= 1_000_000 ? 'var(--primary-soft)' : 'var(--accent-soft)',
                  fontSize: 12.5,
                }}
              >
                {numericAmount >= 1_000_000 ? (
                  <><Award size={14} style={{ verticalAlign: 'middle' }} /> <strong>Layak Sertifikat Wakaf Uang (SWU)!</strong></>
                ) : (
                  <>Nominal ≥ Rp 1.000.000 otomatis ditandai <strong>Layak Sertifikat Wakaf Uang (SWU)</strong>.</>
                )}
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: detail.paymentChannelInfo.qrisInstantAvailable ? 'var(--primary-soft)' : 'var(--warning-soft)',
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                <strong>{detail.paymentChannelInfo.qrisInstantAvailable ? 'Metode: QRIS ShopeePay Aktif' : 'Status Kanal Pembayaran'}</strong>
                <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{detail.paymentChannelInfo.note}</div>
              </div>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
                Tampilkan sebagai <strong>Hamba Allah</strong>
              </label>

              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Doa / Niat Wakaf (Opsional)
                <textarea
                  className="textarea"
                  style={{ marginTop: 6 }}
                  rows={2}
                  maxLength={240}
                  value={wakifDoa}
                  onChange={(e) => setWakifDoa(e.target.value)}
                  placeholder="Bismillah, semoga menjadi amal jariyah..."
                />
              </label>

              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                <input type="checkbox" checked={ikrarAccepted} onChange={(e) => setIkrarAccepted(e.target.checked)} style={{ marginTop: 2 }} />
                <span>
                  Saya berniat mewakafkan dana tersebut secara ikhlas melalui <strong>{detail.nazhirName}</strong> untuk dimanfaatkan sesuai akad {detail.akadType}.
                </span>
              </label>

              {formErr ? <div className="badge badge-danger" style={{ padding: 10, borderRadius: 10, width: '100%' }}>{formErr}</div> : null}

              <button type="submit" className="btn btn-gold" disabled={submitting} style={{ width: '100%', padding: '13px 16px' }}>
                {!session ? (
                  <><Lock size={15} /> Masuk untuk Berwakaf</>
                ) : submitting ? (
                  'Memproses Ikrar Wakaf...'
                ) : (
                  <>Lanjut ke Pembayaran Wakaf ({fmtRp(numericAmount)}) <ArrowRight size={15} /></>
                )}
              </button>
            </form>
          ) : null}

          {flowStep === 'payment' && invoice ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className={`badge ${badgeStatus(invoice.paymentStatus).cls}`}>{badgeStatus(invoice.paymentStatus).label}</span>
                {countdownText && invoice.paymentStatus === 'pending' ? (
                  <span className="badge badge-info"><Clock size={12} /> {countdownText}</span>
                ) : null}
              </div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Instruksi Pembayaran Wakaf</h2>
              <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Referensi</span>
                  <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0 4px' }} onClick={() => void copyText(invoice.wakafReference, 'ref')}>
                    <code>{invoice.wakafReference}</code> {copiedKey === 'ref' ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Nominal Pokok</span><span>{fmtRp(invoice.baseAmountIdr)}</span>
                </div>
                {invoice.uniqueCode > 0 ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Kode Unik</span><span>+ {fmtRp(invoice.uniqueCode)}</span>
                  </div>
                ) : null}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <strong>Total Bayar</strong>
                  <strong style={{ color: 'var(--primary)', fontSize: 18 }}>{fmtRp(invoice.amountIdr)}</strong>
                </div>
              </div>

              {invoice.qrisUrl || invoice.qrisPayload ? (
                <>
                  <QrisDisplayCard
                    qrisUrl={invoice.qrisUrl}
                    qrisPayload={invoice.qrisPayload}
                    merchantName={invoice.merchantName || detail.paymentChannelInfo.merchantName}
                  />
                  <button type="button" className="btn btn-primary" disabled={checking} onClick={() => void handleCheckPayment(false)} style={{ width: '100%' }}>
                    <RefreshCw size={14} /> {checking ? 'Memeriksa Pembayaran...' : 'Saya Sudah Bayar, Cek Status'}
                  </button>
                </>
              ) : (
                <>
                  <div style={{ padding: 14, borderRadius: 14, background: 'var(--warning-soft)', fontSize: 12.5, lineHeight: 1.6 }}>
                    {invoice.paymentInstruction}
                  </div>
                  <button type="button" className="btn btn-primary" disabled={checking} onClick={() => void handleCheckPayment(false)} style={{ width: '100%' }}>
                    <RefreshCw size={14} /> {checking ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                  </button>
                </>
              )}

              {invoice.statusMessage ? (
                <div className="badge badge-info" style={{ padding: 10, borderRadius: 10, width: '100%' }}>{invoice.statusMessage}</div>
              ) : null}

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setFlowStep('form')}>Kembali</button>
                <Link to="/profile?tab=transactions&sub=wakaf" className="btn btn-outline btn-sm" style={{ flex: 1 }}>Lihat di Profil</Link>
              </div>
            </div>
          ) : null}

          {flowStep === 'success' && invoice ? (
            <div className="card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <CheckCircle2 size={54} color="var(--primary)" style={{ margin: '0 auto' }} />
              <h2 style={{ margin: 0 }}>Alhamdulillah, Wakaf Terverifikasi!</h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Ref: <code>{invoice.wakafReference}</code> · Total <strong>{fmtRp(invoice.amountIdr)}</strong>
              </p>
              {invoice.certificateEligible ? (
                <span className="badge badge-gold" style={{ margin: '0 auto', padding: '6px 12px' }}>
                  <Award size={14} /> Layak Sertifikat Wakaf Uang (SWU)
                </span>
              ) : null}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => window.print()}>
                  <Printer size={14} /> Cetak Bukti
                </button>
                <Link to="/profile?tab=transactions&sub=wakaf" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Riwayat Profil
                </Link>
              </div>
            </div>
          ) : null}

          {session && myHistory.length > 0 ? (
            <div className="card" style={{ marginTop: 14, padding: 16 }}>
              <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>
                Riwayat Wakaf Anda di Proyek Ini ({myHistory.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {myHistory.slice(0, 5).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => openExistingWakaf(w)}
                    style={{
                      width: '100%',
                      padding: 10,
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                      background: 'var(--bg-soft)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      color: 'inherit',
                      textAlign: 'left',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 12.5 }}>{fmtRp(w.amountIdr)}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{w.wakafReference}</div>
                    </div>
                    <span className={`badge ${badgeStatus(w.paymentStatus).cls}`} style={{ fontSize: 10 }}>
                      {badgeStatus(w.paymentStatus).label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
