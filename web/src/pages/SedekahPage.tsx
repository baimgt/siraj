import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Droplets,
  FileText,
  HandHeart,
  Heart,
  Info,
  Leaf,
  Lock,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { SirajSession, webApi, WebApiError } from '../services/api';
import { QrisDisplayCard } from '../components/QrisDisplayCard';

interface Props {
  session: SirajSession | null;
  onRequireLogin: (returnTo: string) => void;
}

type CampaignListItem = Awaited<ReturnType<typeof webApi.getCampaigns>>['data'][number];
type CampaignDetail = Awaited<ReturnType<typeof webApi.getCampaignDetail>>['data'];
type DonationHistoryItem = Awaited<ReturnType<typeof webApi.getDonationHistory>>['data']['items'][number];

const PRESET_AMOUNTS = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000];

const CATEGORY_META: Record<
  string,
  { label: string; gradient: string; icon: React.ComponentType<{ size?: number; color?: string }> }
> = {
  all: {
    label: 'Semua Program',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #047857 55%, #0f766e 100%)',
    icon: Heart,
  },
  air_bersih: {
    label: 'Air Bersih & Masjid',
    gradient: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 52%, #0d9488 100%)',
    icon: Droplets,
  },
  pendidikan: {
    label: 'Pendidikan & Tahfidz',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #059669 55%, #a17e12 100%)',
    icon: BookOpen,
  },
  kemanusiaan: {
    label: 'Pangan & Bencana',
    gradient: 'linear-gradient(135deg, #7c2d12 0%, #b45309 55%, #065f46 100%)',
    icon: HandHeart,
  },
  kesehatan: {
    label: 'Kesehatan',
    gradient: 'linear-gradient(135deg, #134e4a 0%, #0f766e 60%, #10b981 100%)',
    icon: Heart,
  },
  lingkungan: {
    label: 'Lingkungan Hijau',
    gradient: 'linear-gradient(135deg, #14532d 0%, #15803d 55%, #047857 100%)',
    icon: Leaf,
  },
};

const ALLOC_COLORS = ['#047857', '#c9a227', '#0284c7', '#0f766e', '#6d28d9'];

function formatRupiah(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function formatCountdown(expiresAtIso: string | null, nowMs: number): string {
  if (!expiresAtIso) return '';
  const diff = new Date(expiresAtIso).getTime() - nowMs;
  if (diff <= 0) return 'Waktu habis';
  const mins = Math.floor(diff / 60_000);
  const secs = Math.floor((diff % 60_000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getStatusBadge(status: string): { cls: string; label: string } {
  switch (status) {
    case 'verified_paid':
      return { cls: 'badge-emerald', label: 'TERVERIFIKASI' };
    case 'pending':
      return { cls: 'badge-warning', label: 'MENUNGGU PEMBAYARAN' };
    case 'expired':
      return { cls: 'badge-danger', label: 'KEDALUWARSA' };
    case 'failed':
      return { cls: 'badge-danger', label: 'GAGAL' };
    default:
      return { cls: 'badge-info', label: status.toUpperCase() };
  }
}

function getDisbursementLabel(status: string): string {
  switch (status) {
    case 'awaiting_payment':
      return 'Menunggu pembayaran terverifikasi';
    case 'awaiting_disbursement':
      return 'Dana terverifikasi, siap dijadwalkan penyaluran';
    case 'in_progress':
      return 'Sedang dalam proses penyaluran ke penerima';
    case 'disbursed':
      return 'Sudah disalurkan ke penerima manfaat';
    default:
      return status;
  }
}

export const SedekahPage: React.FC<Props> = ({ session, onRequireLogin }) => {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();

  // Listing state
  const [campaigns, setCampaigns] = useState<CampaignListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Detail state
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [activeTab, setActiveTab] = useState<'story' | 'allocation' | 'updates' | 'donors'>('story');

  // My history for this campaign
  const [myDonations, setMyDonations] = useState<DonationHistoryItem[]>([]);

  // Donation flow state
  const [flowStep, setFlowStep] = useState<'form' | 'payment' | 'success'>('form');
  const [amountInput, setAmountInput] = useState('50000');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [doaMessage, setDoaMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [activeInvoice, setActiveInvoice] = useState<{
    id: string;
    paymentReference: string;
    paymentProvider: 'webhook' | 'shopeepay_gateway' | 'qris_static';
    campaignTitle: string;
    baseAmountIdr: number;
    uniqueCode: number;
    amountIdr: number;
    paymentStatus: string;
    qrisUrl: string | null;
    qrisPayload?: string | null;
    merchantName?: string | null;
    paymentExpiresAt: string | null;
    paymentInstruction: string;
    providerIssuer?: string | null;
    providerTransactionId?: string | null;
    paidAt?: string | null;
    statusMessage?: string;
  } | null>(null);

  const [checkingPayment, setCheckingPayment] = useState(false);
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
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const loadCampaigns = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const res = await webApi.getCampaigns();
      setCampaigns(res.data);
    } catch (err) {
      setListError(err instanceof WebApiError ? err.message : 'Gagal memuat daftar kampanye sedekah.');
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadDetail = useCallback(
    async (campaignSlug: string) => {
      setDetailLoading(true);
      setDetailError('');
      try {
        const res = await webApi.getCampaignDetail(campaignSlug);
        setDetail(res.data);
        if (session) {
          const hist = await webApi.getDonationHistory();
          setMyDonations(hist.data.items.filter((d) => d.campaignTitle === res.data.title));
        } else {
          setMyDonations([]);
        }
      } catch (err) {
        setDetailError(err instanceof WebApiError ? err.message : 'Kampanye tidak ditemukan.');
        setDetail(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [session],
  );

  useEffect(() => {
    if (!slug) {
      void loadCampaigns();
    } else {
      setFlowStep('form');
      setActiveInvoice(null);
      setActiveTab('story');
      setFormError('');
      void loadDetail(slug);
    }
  }, [slug, loadCampaigns, loadDetail]);

  // Countdown tick while waiting for QRIS payment
  useEffect(() => {
    if (flowStep !== 'payment' || !activeInvoice?.paymentExpiresAt) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [flowStep, activeInvoice?.paymentExpiresAt]);

  const handleCheckPayment = useCallback(
    async (silent = false) => {
      if (!activeInvoice) return;
      if (!silent) setCheckingPayment(true);
      try {
        const res = await webApi.checkDonationPayment(activeInvoice.id);
        setActiveInvoice((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: res.data.paymentStatus,
                providerIssuer: res.data.providerIssuer ?? prev.providerIssuer,
                providerTransactionId: res.data.providerTransactionId ?? prev.providerTransactionId,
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
          setActiveInvoice((prev) =>
            prev
              ? {
                  ...prev,
                  statusMessage:
                    err instanceof WebApiError ? err.message : 'Gagal memeriksa status pembayaran.',
                }
              : prev,
          );
        }
      } finally {
        if (!silent) setCheckingPayment(false);
      }
    },
    [activeInvoice, slug, loadDetail],
  );

  // Auto-poll payment every 10s when QRIS gateway is active and invoice is pending
  useEffect(() => {
    if (
      flowStep !== 'payment' ||
      !activeInvoice ||
      activeInvoice.paymentStatus !== 'pending' ||
      !(
        activeInvoice.paymentProvider === 'shopeepay_gateway' ||
        (activeInvoice.paymentProvider === 'qris_static' && detail?.paymentChannelInfo.qrisInstantAvailable)
      )
    ) {
      return;
    }
    const timer = setInterval(() => {
      void handleCheckPayment(true);
    }, 10_000);
    return () => clearInterval(timer);
  }, [flowStep, activeInvoice, detail, handleCheckPayment]);

  const handleSubmitDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!session) {
      onRequireLogin(`/sedekah/${detail.slug}`);
      return;
    }
    setFormError('');
    if (numericAmount < 1000) {
      setFormError('Nominal sedekah minimal Rp 1.000.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await webApi.createDonation({
        campaignSlug: detail.slug,
        amountIdr: numericAmount,
        doaMessage: doaMessage.trim() || undefined,
        isAnonymous,
        isRecurring,
      });
      setActiveInvoice({ ...res.data });
      setFlowStep('payment');
      setDoaMessage('');
      void loadDetail(detail.slug);
    } catch (err) {
      setFormError(err instanceof WebApiError ? err.message : 'Gagal membuat permintaan donasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const openExistingDonation = (d: DonationHistoryItem) => {
    setActiveInvoice({
      id: d.id,
      paymentReference: d.paymentReference,
      paymentProvider: d.paymentProvider ?? 'webhook',
      campaignTitle: d.campaignTitle,
      baseAmountIdr: d.baseAmountIdr ?? d.amountIdr,
      uniqueCode: d.uniqueCode ?? 0,
      amountIdr: d.amountIdr,
      paymentStatus: d.paymentStatus,
      qrisUrl: d.qrisUrl ?? null,
      qrisPayload: d.qrisPayload ?? null,
      paymentExpiresAt: d.paymentExpiresAt ?? null,
      paymentInstruction:
        d.paymentProvider === 'shopeepay_gateway'
          ? `Scan QRIS dengan nominal TEPAT ${formatRupiah(d.amountIdr)} termasuk kode unik Rp ${d.uniqueCode ?? 0}.`
          : d.paymentProvider === 'qris_static'
            ? `Scan QRIS Dinamis dengan nominal TEPAT ${formatRupiah(d.amountIdr)} (termasuk kode unik Rp ${d.uniqueCode ?? 0}). Verifikasi otomatis akan aktif setelah server gateway ShopeePay dihubungkan.`
            : 'Nomor referensi donasi ini tersimpan aman di akun Anda. Kanal QRIS pembayaran otomatis sedang menunggu aktivasi pada server.',
      providerIssuer: d.providerIssuer,
      providerTransactionId: d.providerTransactionId,
      paidAt: d.paidAt,
    });
    setFlowStep(d.paymentStatus === 'verified_paid' ? 'success' : 'payment');
  };

  const matchedImpact = useMemo(() => {
    if (!detail?.impactExamples?.length || numericAmount <= 0) return null;
    const sorted = [...detail.impactExamples].sort((a, b) => a.amountIdr - b.amountIdr);
    let picked = sorted[0];
    for (const ex of sorted) {
      if (numericAmount >= ex.amountIdr) picked = ex;
    }
    return picked;
  }, [detail, numericAmount]);

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.partnerOrganization.toLowerCase().includes(q) ||
        (c.location || '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, categoryFilter, search]);

  // === VIEW 1: CAMPAIGN LISTING (/sedekah) ===
  if (!slug) {
    const totalCollectedAll = campaigns.reduce((s, c) => s + c.collectedAmountIdr, 0);
    const totalDonorsAll = campaigns.reduce((s, c) => s + c.donorsCount, 0);
    const qrisReadyAny = campaigns.some((c) => c.paymentGatewayActive || c.qrisStaticAvailable);

    return (
      <div className="app-container" style={{ marginTop: 20, paddingBottom: 56 }}>
        <section className="hero animate-fade-up" style={{ padding: 36, marginTop: 0 }}>
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexWrap: 'wrap', gap: 28, justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ maxWidth: 660 }}>
              <div className="hero-chip">
                <Heart size={13} /> Smart Sedekah · Transparan &amp; Terverifikasi
              </div>
              <h1 style={{ fontSize: 'clamp(26px, 3.6vw, 40px)', marginTop: 14 }}>
                Berbagi Kebaikan dengan Rincian Jelas &amp; Terlacak
              </h1>
              <p>
                Pilih program sosial yang Anda ingin bantu, pelajari cerita lengkap &amp; rencana alokasi dananya,
                lalu pantau status pembayaran hingga riwayat kwitansi langsung di akun Profil Anda.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
                <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '7px 12px' }}>
                  <ShieldCheck size={13} /> 100% Data Nyata Tanpa Angka Dummy
                </span>
                <span
                  className="badge"
                  style={{
                    background: qrisReadyAny ? 'rgba(16,185,129,0.34)' : 'rgba(242,208,107,0.22)',
                    color: '#fff',
                    padding: '7px 12px',
                  }}
                >
                  <QrCode size={13} /> {qrisReadyAny ? 'QRIS Otomatis Aktif' : 'Kanal QRIS Menunggu Aktivasi'}
                </span>
              </div>
            </div>

            <div className="prayer-glass" style={{ minWidth: 260 }}>
              <div style={{ fontSize: 11.5, color: '#f2d06b', fontWeight: 800, letterSpacing: '0.06em' }}>
                RINGKASAN PROGRAM AKTIF
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>
                {formatRupiah(totalCollectedAll)}
              </div>
              <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>
                Total dana terverifikasi dari <strong>{totalDonorsAll}</strong> donatur nyata
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <Link
                  to="/profile?tab=transactions&sub=sedekah"
                  className="btn btn-gold btn-sm"
                  style={{ flex: 1 }}
                >
                  <Wallet size={13} /> Riwayat Donasi Saya
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Cara Berdonasi — 4 Langkah Jelas */}
        <section className="card" style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Info size={18} color="var(--primary)" />
            <h2 style={{ margin: 0, fontSize: 17 }}>Cara Berdonasi di Smart Sedekah</h2>
          </div>
          <div className="grid-4" style={{ gap: 12 }}>
            {[
              { step: '1', title: 'Pilih Kampanye', desc: 'Klik program untuk membaca cerita lengkap, lokasi, penerima manfaat & rencana alokasi dana.' },
              { step: '2', title: 'Tentukan Nominal & Doa', desc: 'Pilih nominal cepat atau ketik sendiri, tambahkan doa, atau aktifkan opsi Hamba Allah (anonim).' },
              { step: '3', title: 'Selesaikan Pembayaran', desc: 'Scan QRIS dengan nominal tepat (termasuk kode unik) atau simpan nomor referensi pembayaran Anda.' },
              { step: '4', title: 'Terverifikasi & Tercatat', desc: 'Begitu pembayaran terdeteksi, status otomatis TERVERIFIKASI & kwitansi muncul di Profil Anda.' },
            ].map((item) => (
              <div key={item.step} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                <span className="badge badge-emerald" style={{ marginBottom: 8 }}>Langkah {item.step}</span>
                <div style={{ fontWeight: 800, fontSize: 14.5 }}>{item.title}</div>
                <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Search & Filter */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22, marginBottom: 18 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kampanye, lokasi, atau lembaga penyalur..."
            />
          </div>
          {['all', 'air_bersih', 'pendidikan', 'kemanusiaan'].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`btn btn-sm ${categoryFilter === cat ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {CATEGORY_META[cat]?.label || cat}
            </button>
          ))}
        </div>

        {listError ? (
          <div className="card" style={{ background: 'var(--danger-soft)', color: 'var(--danger)', fontWeight: 700 }}>
            {listError}
          </div>
        ) : null}

        {listLoading ? (
          <div className="card" style={{ textAlign: 'center', padding: 40 }}>
            <span className="typing-dots"><span /><span /><span /></span>
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>Memuat kampanye terverifikasi dari server...</p>
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
            Tidak ada kampanye yang cocok dengan pencarian Anda.
          </div>
        ) : (
          <div className="grid-3">
            {filteredCampaigns.map((c) => {
              const meta = CATEGORY_META[c.category] || CATEGORY_META.all;
              const CatIcon = meta.icon;
              return (
                <article
                  key={c.slug}
                  className="card card-interactive"
                  style={{ padding: 0, display: 'flex', flexDirection: 'column' }}
                  onClick={() => navigate(`/sedekah/${c.slug}`)}
                >
                  <div
                    style={{
                      background: meta.gradient,
                      padding: '22px 20px',
                      color: '#fff',
                      position: 'relative',
                      overflow: 'hidden',
                      minHeight: 132,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <CatIcon size={88} color="rgba(255,255,255,0.16)" />
                    <div style={{ position: 'absolute', inset: 0, padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
                          {meta.label}
                        </span>
                        <span className="badge" style={{ background: 'rgba(0,0,0,0.28)', color: '#f8e4a3' }}>
                          {c.deadlineLabel || 'Berkelanjutan'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.92)' }}>
                        <MapPin size={13} /> {c.location || 'Indonesia'}
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: 20, display: 'flex', flexDirection: 'column', flex: 1, gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                      <BadgeCheck size={15} /> {c.partnerOrganization}
                    </div>
                    <h3 style={{ margin: 0, fontSize: 17, lineHeight: 1.35 }}>{c.title}</h3>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, flex: 1 }}>
                      {c.summary}
                    </p>

                    <div style={{ marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                        <strong style={{ color: 'var(--primary)' }}>{formatRupiah(c.collectedAmountIdr)}</strong>
                        <span style={{ color: 'var(--text-muted)' }}>Target {formatRupiah(c.targetAmountIdr)}</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${c.progressPercent}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                        <span><strong>{c.donorsCount}</strong> donatur terverifikasi</span>
                        <span><strong>{c.progressPercent}%</strong> tercapai</span>
                      </div>
                      {(c.pendingAmountIdr ?? 0) > 0 ? (
                        <div style={{ fontSize: 11.5, color: 'var(--warning)', marginTop: 4 }}>
                          + {formatRupiah(c.pendingAmountIdr ?? 0)} ({c.pendingCount} menunggu pembayaran)
                        </div>
                      ) : null}
                    </div>

                    <button type="button" className="btn btn-primary btn-sm" style={{ width: '100%', marginTop: 6 }}>
                      Lihat Detail &amp; Donasi <ArrowRight size={14} />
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

  // === VIEW 2: CAMPAIGN DETAIL + PAYMENT WIZARD (/sedekah/:slug) ===
  if (detailLoading) {
    return (
      <div className="app-container" style={{ marginTop: 40, paddingBottom: 60 }}>
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <span className="typing-dots"><span /><span /><span /></span>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Memuat detail kampanye &amp; status pembayaran...</p>
        </div>
      </div>
    );
  }

  if (detailError || !detail) {
    return (
      <div className="app-container" style={{ marginTop: 40, paddingBottom: 60, maxWidth: 560 }}>
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <h2 style={{ marginTop: 0 }}>Kampanye Tidak Ditemukan</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{detailError || 'Program yang Anda cari mungkin sudah selesai.'}</p>
          <Link to="/sedekah" className="btn btn-primary">
            <ArrowLeft size={15} /> Kembali ke Smart Sedekah
          </Link>
        </div>
      </div>
    );
  }

  const meta = CATEGORY_META[detail.category] || CATEGORY_META.all;
  const CatIcon = meta.icon;
  const shareUrl = `${window.location.origin}/sedekah/${detail.slug}`;
  const countdownText = activeInvoice?.paymentExpiresAt ? formatCountdown(activeInvoice.paymentExpiresAt, nowMs) : '';

  return (
    <div className="app-container" style={{ marginTop: 18, paddingBottom: 60 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <Link to="/sedekah" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Semua Kampanye
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void copyText(shareUrl, 'share')}>
            {copiedKey === 'share' ? <Check size={14} /> : <Share2 size={14} />}
            {copiedKey === 'share' ? 'Link Disalin!' : 'Bagikan'}
          </button>
          <Link to="/profile?tab=transactions&sub=sedekah" className="btn btn-outline btn-sm">
            <Wallet size={14} /> Riwayat Saya
          </Link>
        </div>
      </div>

      <div className="sedekah-detail-grid">
        {/* LEFT COLUMN: STORY, ALLOCATION, UPDATES, DONORS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <article className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div
              style={{
                background: meta.gradient,
                padding: '32px 28px',
                color: '#fff',
                position: 'relative',
                minHeight: 190,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div style={{ position: 'absolute', right: -14, bottom: -18, opacity: 0.16, pointerEvents: 'none' }}>
                <CatIcon size={170} color="#fff" />
              </div>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>{meta.label}</span>
                <span className="badge" style={{ background: 'rgba(16,185,129,0.34)', color: '#ecfdf5' }}>
                  <BadgeCheck size={12} /> {detail.partnerVerified ? 'Lembaga Mitra Terverifikasi' : 'Mitra Program'}
                </span>
                <span className="badge" style={{ background: 'rgba(0,0,0,0.26)', color: '#f8e4a3' }}>
                  <MapPin size={12} /> {detail.location}
                </span>
              </div>
              <div style={{ position: 'relative', zIndex: 1 }}>
                <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(22px, 3vw, 30px)', lineHeight: 1.2 }}>
                  {detail.title}
                </h1>
                <p style={{ margin: 0, fontSize: 14.5, color: 'rgba(255,255,255,0.9)', maxWidth: 660, lineHeight: 1.55 }}>
                  {detail.summary}
                </p>
              </div>
            </div>

            <div style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>
                    {formatRupiah(detail.collectedAmountIdr)}
                  </span>{' '}
                  <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                    terkumpul dari target <strong>{formatRupiah(detail.targetAmountIdr)}</strong>
                  </span>
                </div>
                <span className="badge badge-emerald">{detail.progressPercent}% Tercapai</span>
              </div>

              <div className="progress-track" style={{ height: 11, margin: '12px 0 16px' }}>
                <div className="progress-fill" style={{ width: `${detail.progressPercent}%` }} />
              </div>

              <div className="grid-4" style={{ gap: 10 }}>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>DONATUR</div>
                  <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{detail.donorsCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Terverifikasi</div>
                </div>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>TERSALURKAN</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4 }}>{formatRupiah(detail.disbursedAmountIdr)}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Laporan resmi</div>
                </div>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>MENUNGGU BAYAR</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4, color: 'var(--warning)' }}>
                    {formatRupiah(detail.pendingAmountIdr)}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{detail.pendingCount} transaksi</div>
                </div>
                <div style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>STATUS</div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, marginTop: 5, color: 'var(--primary)' }}>
                    {detail.deadlineLabel}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Dana nyata</div>
                </div>
              </div>
            </div>
          </article>

          {/* Tabs Navigation */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              { id: 'story', label: 'Cerita & Tujuan', icon: FileText },
              { id: 'allocation', label: 'Rencana Dana', icon: Wallet },
              { id: 'updates', label: `Kabar (${detail.disbursementReports.length})`, icon: Sparkles },
              { id: 'donors', label: `Doa & Donatur (${detail.recentDonors.length})`, icon: Users },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${activeTab === id ? 'btn-primary' : 'btn-outline'}`}
                style={{ borderRadius: 999 }}
                onClick={() => setActiveTab(id as typeof activeTab)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          {activeTab === 'story' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h2 style={{ margin: '0 0 10px', fontSize: 19 }}>Cerita &amp; Latar Belakang Program</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14.5, lineHeight: 1.75, color: 'var(--text-secondary)' }}>
                  {detail.story.split('\n\n').map((para, idx) => (
                    <p key={idx} style={{ margin: 0 }}>{para}</p>
                  ))}
                </div>
              </div>

              <div className="card" style={{ background: 'var(--primary-soft)', padding: 16, borderColor: 'var(--border)' }}>
                <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--primary)', marginBottom: 4 }}>
                  Penerima Manfaat
                </div>
                <div style={{ fontSize: 14 }}>{detail.beneficiaryInfo}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
                  Dikelola bersama: <strong>{detail.partnerOrganization}</strong> · Wilayah: <strong>{detail.location}</strong>
                </div>
              </div>

              {detail.impactExamples.length > 0 ? (
                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Estimasi Dampak Sedekah Anda</h3>
                  <div className="grid-2" style={{ gap: 10 }}>
                    {detail.impactExamples.map((ex) => (
                      <button
                        key={ex.amountIdr}
                        type="button"
                        onClick={() => {
                          setAmountInput(String(ex.amountIdr));
                          setFlowStep('form');
                        }}
                        className="card card-interactive"
                        style={{ padding: 14, textAlign: 'left', borderColor: numericAmount === ex.amountIdr ? 'var(--primary)' : undefined }}
                      >
                        <div style={{ fontWeight: 800, color: 'var(--primary)', fontSize: 15 }}>
                          {formatRupiah(ex.amountIdr)}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                          {ex.label}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {detail.highlights.length > 0 ? (
                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Komitmen Transparansi</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {detail.highlights.map((h, i) => (
                      <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                        <CheckCircle2 size={17} color="var(--primary)" style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'allocation' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: 19 }}>Rencana Penggunaan Dana</h2>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Gambaran alokasi dana per pos penyaluran agar Anda tahu persis ke mana sedekah digunakan.
                </p>
              </div>
              {detail.fundAllocation.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>Rincian alokasi sedang diperbarui oleh lembaga mitra.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {detail.fundAllocation.map((pos, idx) => (
                    <div key={pos.label} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <strong style={{ fontSize: 14 }}>{pos.label}</strong>
                        <span className="badge badge-emerald">{pos.percentage}%</span>
                      </div>
                      <div className="progress-track" style={{ height: 8, marginBottom: 6 }}>
                        <div
                          style={{
                            width: `${pos.percentage}%`,
                            height: '100%',
                            borderRadius: 999,
                            background: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{pos.description}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        Estimasi nilai dari target: {formatRupiah((detail.targetAmountIdr * pos.percentage) / 100)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ padding: 14, borderRadius: 14, background: 'var(--accent-soft)', fontSize: 12.5, lineHeight: 1.55 }}>
                <strong>Lembaga Penyalur:</strong> {detail.partnerOrganization} · <strong>Status Verifikasi:</strong>{' '}
                {detail.partnerVerified ? 'Terverifikasi oleh SIRAJ' : 'Dalam peninjauan'}
              </div>
            </div>
          ) : null}

          {activeTab === 'updates' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>Kabar Terbaru &amp; Laporan Penyaluran</h2>
              {detail.disbursementReports.length === 0 ? (
                <div style={{ padding: 26, borderRadius: 16, background: 'var(--bg-soft)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <Sparkles size={26} color="var(--primary)" style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>Belum ada laporan penyaluran tahap pertama</div>
                  <div style={{ fontSize: 13 }}>
                    Kampanye ini menampilkan 100% data nyata. Laporan penyaluran resmi akan diterbitkan di sini setelah dana terverifikasi mulai disalurkan.
                  </div>
                </div>
              ) : (
                detail.disbursementReports.map((rep, idx) => (
                  <div key={idx} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', borderLeft: '4px solid var(--primary)' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', marginBottom: 4 }}>
                      Laporan Tahap {idx + 1}
                    </div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>{rep}</div>
                  </div>
                ))
              )}
            </div>
          ) : null}

          {activeTab === 'donors' ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>Doa &amp; Dukungan Donatur Terverifikasi</h2>
              {detail.recentDonors.length === 0 ? (
                <div style={{ padding: 26, borderRadius: 16, background: 'var(--bg-soft)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <Heart size={26} color="var(--danger)" style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>Jadilah donatur pertama untuk kampanye ini</div>
                  <div style={{ fontSize: 13 }}>
                    Hanya donasi berstatus TERVERIFIKASI yang muncul di daftar ini (tanpa nama atau angka simulasi).
                  </div>
                </div>
              ) : (
                detail.recentDonors.map((d) => (
                  <div key={d.id} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: 'var(--primary-soft)',
                            color: 'var(--primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: 13,
                          }}
                        >
                          {d.donorName.slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13.5 }}>{d.donorName}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {d.paidAt ? new Date(d.paidAt).toLocaleString('id-ID') : ''}
                          </div>
                        </div>
                      </div>
                      <strong style={{ color: 'var(--primary)' }}>{formatRupiah(d.amountIdr)}</strong>
                    </div>
                    {d.doaMessage ? (
                      <p style={{ margin: '10px 0 0', fontSize: 13, fontStyle: 'italic', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        “{d.doaMessage}”
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>

        {/* RIGHT COLUMN: STICKY DONATION & PAYMENT FLOW */}
        <div className="sedekah-sticky-panel">
          {flowStep === 'form' ? (
            <form onSubmit={(e) => void handleSubmitDonation(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <span className="badge badge-gold" style={{ marginBottom: 8 }}>
                  <HandHeart size={12} /> Form Sedekah
                </span>
                <h2 style={{ margin: 0, fontSize: 19 }}>Pilih Nominal Sedekah</h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Mulai dari Rp 1.000 · Tersimpan rapi di Riwayat Profil Anda.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {PRESET_AMOUNTS.map((amt) => {
                  const selected = numericAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setAmountInput(String(amt))}
                      style={{ justifyContent: 'center', fontWeight: 800, padding: '10px 8px' }}
                    >
                      {formatRupiah(amt)}
                    </button>
                  );
                })}
              </div>

              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Atau masukkan nominal lain (Rp)
                <input
                  className="input"
                  style={{ marginTop: 6, fontSize: 17, fontWeight: 800 }}
                  inputMode="numeric"
                  value={numericAmount > 0 ? numericAmount.toLocaleString('id-ID') : ''}
                  onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="Contoh: 75000"
                />
              </label>

              {matchedImpact ? (
                <div style={{ padding: 11, borderRadius: 12, background: 'var(--primary-soft)', fontSize: 12.5, color: 'var(--text)' }}>
                  <strong style={{ color: 'var(--primary)' }}>Perkiraan dampak:</strong> {matchedImpact.label}
                </div>
              ) : null}

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: detail.paymentChannelInfo.qrisInstantAvailable ? 'var(--primary-soft)' : 'var(--warning-soft)',
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <QrCode size={14} />
                  {detail.paymentChannelInfo.qrisInstantAvailable
                    ? 'Metode: QRIS Otomatis (Instan)'
                    : 'Status Kanal Pembayaran'}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>{detail.paymentChannelInfo.note}</div>
              </div>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                />
                Sembunyikan nama saya (tampil sebagai <strong>Hamba Allah</strong>)
              </label>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                />
                Tandai sebagai niat donasi rutin
              </label>

              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Doa &amp; Dukungan (Opsional)</span>
                  <span style={{ color: 'var(--text-muted)' }}>{doaMessage.length}/240</span>
                </span>
                <textarea
                  className="textarea"
                  style={{ marginTop: 6 }}
                  rows={2}
                  maxLength={240}
                  value={doaMessage}
                  onChange={(e) => setDoaMessage(e.target.value)}
                  placeholder="Semoga menjadi amal jariyah yang berkah..."
                />
              </label>

              {formError ? (
                <div className="badge badge-danger" style={{ padding: 10, borderRadius: 10, width: '100%' }}>
                  {formError}
                </div>
              ) : null}

              <button type="submit" className="btn btn-gold" disabled={submitting} style={{ width: '100%', padding: '13px 16px' }}>
                {!session ? (
                  <>
                    <Lock size={15} /> Masuk untuk Berdonasi
                  </>
                ) : submitting ? (
                  'Menyiapkan Transaksi...'
                ) : (
                  <>
                    Lanjut ke Pembayaran ({formatRupiah(numericAmount)}) <ArrowRight size={15} />
                  </>
                )}
              </button>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                <ShieldCheck size={12} style={{ verticalAlign: 'middle' }} /> Pembayaran diverifikasi server dengan audit keamanan.
              </div>
            </form>
          ) : null}

          {flowStep === 'payment' && activeInvoice ? (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <span className={`badge ${getStatusBadge(activeInvoice.paymentStatus).cls}`}>
                  {getStatusBadge(activeInvoice.paymentStatus).label}
                </span>
                {countdownText && activeInvoice.paymentStatus === 'pending' ? (
                  <span className="badge badge-info">
                    <Clock size={12} /> {countdownText}
                  </span>
                ) : null}
              </div>

              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>Instruksi Pembayaran</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{activeInvoice.campaignTitle}</div>
              </div>

              <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>No. Referensi</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontWeight: 800 }}
                    onClick={() => void copyText(activeInvoice.paymentReference, 'ref')}
                  >
                    <code>{activeInvoice.paymentReference}</code>
                    {copiedKey === 'ref' ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Nominal Pokok</span>
                  <span>{formatRupiah(activeInvoice.baseAmountIdr)}</span>
                </div>
                {activeInvoice.uniqueCode > 0 ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Kode Unik Verifikasi</span>
                    <span>+ {formatRupiah(activeInvoice.uniqueCode)}</span>
                  </div>
                ) : null}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Total Bayar</strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', color: 'var(--primary)', fontWeight: 800, fontSize: 18 }}
                    onClick={() => void copyText(String(activeInvoice.amountIdr), 'amt')}
                  >
                    {formatRupiah(activeInvoice.amountIdr)}
                    {copiedKey === 'amt' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>

              {activeInvoice.qrisUrl || activeInvoice.qrisPayload ? (
                <>
                  <QrisDisplayCard
                    qrisUrl={activeInvoice.qrisUrl}
                    qrisPayload={activeInvoice.qrisPayload}
                    merchantName={activeInvoice.merchantName || detail.paymentChannelInfo.merchantName}
                  />

                  <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-soft)', fontSize: 12.5, lineHeight: 1.6 }}>
                    <strong>Cara Membayar:</strong>
                    <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      <li>Buka aplikasi e-wallet atau mobile banking Anda.</li>
                      <li>Pilih menu <strong>Scan / Bayar QRIS</strong> lalu arahkan ke kode di atas.</li>
                      <li>Pastikan nominal <strong>tepat {formatRupiah(activeInvoice.amountIdr)}</strong>.</li>
                      <li>
                        {activeInvoice.paymentProvider === 'shopeepay_gateway'
                          ? 'Setelah berhasil bayar, halaman ini mengecek otomatis tiap 10 detik.'
                          : 'Verifikasi otomatis akan aktif setelah server gateway ShopeePay dihubungkan.'}
                      </li>
                    </ol>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={checkingPayment}
                    onClick={() => void handleCheckPayment(false)}
                    style={{ width: '100%' }}
                  >
                    <RefreshCw size={15} /> {checkingPayment ? 'Memeriksa Pembayaran...' : 'Saya Sudah Bayar, Cek Status'}
                  </button>
                  {activeInvoice.paymentProvider !== 'shopeepay_gateway' ? (
                    <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-soft)', fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      Klik tombol di atas setelah transfer untuk memeriksa apakah pembayaran Anda sudah terdeteksi.
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <div style={{ padding: 14, borderRadius: 14, background: 'var(--warning-soft)', fontSize: 12.5, lineHeight: 1.6 }}>
                    <div style={{ fontWeight: 800, marginBottom: 4 }}>Kanal Pembayaran Otomatis Belum Aktif</div>
                    <div>{activeInvoice.paymentInstruction}</div>
                    <div style={{ marginTop: 8, fontWeight: 700 }}>
                      Catatan penting: Jangan transfer ke rekening yang tidak resmi. Referensi Anda tersimpan aman di menu{' '}
                      <strong>Profil → Riwayat Transaksi</strong>.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={checkingPayment}
                    onClick={() => void handleCheckPayment(false)}
                    style={{ width: '100%' }}
                  >
                    <RefreshCw size={15} /> {checkingPayment ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                  </button>
                </>
              )}

              {activeInvoice.statusMessage ? (
                <div className="badge badge-info" style={{ padding: 10, borderRadius: 10, width: '100%' }}>
                  {activeInvoice.statusMessage}
                </div>
              ) : null}

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setFlowStep('form')}>
                  Buat Donasi Baru
                </button>
                <Link to="/profile?tab=transactions&sub=sedekah" className="btn btn-outline btn-sm" style={{ flex: 1 }}>
                  Lihat di Profil
                </Link>
              </div>
            </div>
          ) : null}

          {flowStep === 'success' && activeInvoice ? (
            <div className="card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <CheckCircle2 size={56} color="var(--primary)" style={{ margin: '0 auto' }} />
              <h2 style={{ margin: 0 }}>Alhamdulillah, Pembayaran Terverifikasi!</h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Jazakallahu khairan. Sedekah Anda telah tercatat resmi di kampanye ini.
              </p>
              <div style={{ textAlign: 'left', padding: 14, borderRadius: 14, background: 'var(--bg-soft)', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Referensi</span>
                  <code>{activeInvoice.paymentReference}</code>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total Terverifikasi</span>
                  <strong style={{ color: 'var(--primary)' }}>{formatRupiah(activeInvoice.amountIdr)}</strong>
                </div>
                {activeInvoice.providerIssuer ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Penyedia / Issuer</span>
                    <strong>{activeInvoice.providerIssuer}</strong>
                  </div>
                ) : null}
                {activeInvoice.paidAt ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Waktu Lunas</span>
                    <span>{new Date(activeInvoice.paidAt).toLocaleString('id-ID')}</span>
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Status Penyaluran</span>
                  <span>{getDisbursementLabel('awaiting_disbursement')}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => window.print()}>
                  <Printer size={14} /> Cetak Kwitansi
                </button>
                <Link to="/profile?tab=transactions&sub=sedekah" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Riwayat Profil
                </Link>
              </div>
            </div>
          ) : null}

          {/* My donations on this campaign */}
          {session && myDonations.length > 0 ? (
            <div className="card" style={{ marginTop: 14, padding: 16 }}>
              <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 10 }}>
                Riwayat Anda di Kampanye Ini ({myDonations.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {myDonations.slice(0, 5).map((d) => {
                  const st = getStatusBadge(d.paymentStatus);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => openExistingDonation(d)}
                      style={{
                        textAlign: 'left',
                        width: '100%',
                        padding: 10,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--bg-soft)',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        color: 'inherit',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 12.5 }}>{formatRupiah(d.amountIdr)}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {d.paymentReference}
                        </div>
                      </div>
                      <span className={`badge ${st.cls}`} style={{ fontSize: 10 }}>{st.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
