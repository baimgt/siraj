import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Calculator,
  Check,
  Copy,
  Eye,
  Heart,
  Printer,
  QrCode,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { webApi, WebApiError } from '../services/api';
import { QrisDisplayCard } from './QrisDisplayCard';

type SubTab = 'sedekah' | 'wakaf' | 'zakat' | 'faraidh' | 'halal' | 'finance';

type DonationItem = Awaited<ReturnType<typeof webApi.getDonationHistory>>['data']['items'][number];
type WakafItem = Awaited<ReturnType<typeof webApi.getWakafHistory>>['data'][number];
type ZakatItem = Awaited<ReturnType<typeof webApi.getZakatHistory>>['data']['items'][number];
type FaraidhItem = Awaited<ReturnType<typeof webApi.getFaraidhHistory>>['data']['items'][number];
type FaraidhDetail = Awaited<ReturnType<typeof webApi.getFaraidhCaseById>>['data'];
type HalalReportItem = Awaited<ReturnType<typeof webApi.getMyHalalReports>>['data'][number];
type FinanceGoalItem = Awaited<ReturnType<typeof webApi.getFinanceGoals>>['data'][number];

interface Props {
  initialSub?: string | null;
  onCountsChange?: (counts: { donations: number; wakaf: number; zakat: number; faraidh: number }) => void;
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function statusMeta(status: string): { cls: string; label: string } {
  switch (status) {
    case 'verified_paid':
      return { cls: 'badge-emerald', label: 'TERVERIFIKASI' };
    case 'pending':
    case 'pending_review':
      return { cls: 'badge-warning', label: 'MENUNGGU' };
    case 'expired':
      return { cls: 'badge-danger', label: 'KEDALUWARSA' };
    case 'failed':
    case 'rejected':
      return { cls: 'badge-danger', label: 'GAGAL / DITOLAK' };
    case 'verified':
    case 'approved':
      return { cls: 'badge-emerald', label: 'DISETUJUI' };
    default:
      return { cls: 'badge-info', label: status.replace(/_/g, ' ').toUpperCase() };
  }
}

function disbursementLabel(s: string): string {
  switch (s) {
    case 'awaiting_payment':
      return 'Menunggu pembayaran terverifikasi';
    case 'awaiting_disbursement':
      return 'Terverifikasi — menunggu jadwal penyaluran';
    case 'in_progress':
      return 'Sedang dalam penyaluran';
    case 'disbursed':
      return 'Sudah disalurkan';
    default:
      return s;
  }
}

const VALID_SUBS: SubTab[] = ['sedekah', 'wakaf', 'zakat', 'faraidh', 'halal', 'finance'];

export const ProfileTransactionsTab: React.FC<Props> = ({ initialSub, onCountsChange }) => {
  const [sub, setSub] = useState<SubTab>(
    initialSub && VALID_SUBS.includes(initialSub as SubTab) ? (initialSub as SubTab) : 'sedekah',
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [donations, setDonations] = useState<DonationItem[]>([]);
  const [wakafList, setWakafList] = useState<WakafItem[]>([]);
  const [zakatList, setZakatList] = useState<ZakatItem[]>([]);
  const [faraidhList, setFaraidhList] = useState<FaraidhItem[]>([]);
  const [halalReports, setHalalReports] = useState<HalalReportItem[]>([]);
  const [financeGoals, setFinanceGoals] = useState<FinanceGoalItem[]>([]);

  // Detail Modals
  const [selectedDonation, setSelectedDonation] = useState<DonationItem | null>(null);
  const [selectedWakaf, setSelectedWakaf] = useState<WakafItem | null>(null);
  const [selectedZakat, setSelectedZakat] = useState<ZakatItem | null>(null);
  const [selectedFaraidh, setSelectedFaraidh] = useState<FaraidhDetail | null>(null);
  const [faraidhLoading, setFaraidhLoading] = useState(false);

  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkNote, setCheckNote] = useState('');
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      webApi.getDonationHistory(),
      webApi.getWakafHistory(),
      webApi.getZakatHistory(),
      webApi.getFaraidhHistory(),
      webApi.getMyHalalReports(),
      webApi.getFinanceGoals(),
    ]);

    const dItems = results[0].status === 'fulfilled' ? results[0].value.data.items : [];
    const wItems = results[1].status === 'fulfilled' ? results[1].value.data : [];
    const zItems = results[2].status === 'fulfilled' ? results[2].value.data.items : [];
    const fItems = results[3].status === 'fulfilled' ? results[3].value.data.items : [];
    const hItems = results[4].status === 'fulfilled' ? results[4].value.data : [];
    const gItems = results[5].status === 'fulfilled' ? results[5].value.data : [];

    setDonations(dItems);
    setWakafList(wItems);
    setZakatList(zItems);
    setFaraidhList(fItems);
    setHalalReports(hItems);
    setFinanceGoals(gItems);

    if (results.every((r) => r.status === 'rejected')) {
      setError('Gagal memuat riwayat detail dari server. Coba muat ulang sebentar lagi.');
    }
    onCountsChange?.({
      donations: dItems.length,
      wakaf: wItems.length,
      zakat: zItems.length,
      faraidh: fItems.length,
    });
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyRef = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleCheckDonation = async (d: DonationItem) => {
    setCheckingId(d.id);
    setCheckNote('');
    try {
      const res = await webApi.checkDonationPayment(d.id);
      setCheckNote(res.data.message);
      if (res.data.paid || res.data.paymentStatus === 'expired') {
        await loadAll();
        setSelectedDonation((prev) =>
          prev && prev.id === d.id
            ? {
                ...prev,
                paymentStatus: res.data.paymentStatus as DonationItem['paymentStatus'],
                providerIssuer: res.data.providerIssuer ?? prev.providerIssuer,
                providerTransactionId: res.data.providerTransactionId ?? prev.providerTransactionId,
                paidAt: res.data.paidAt ?? prev.paidAt,
              }
            : prev,
        );
      }
    } catch (err) {
      setCheckNote(err instanceof WebApiError ? err.message : 'Gagal memeriksa status pembayaran.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleCheckWakaf = async (w: WakafItem) => {
    setCheckingId(w.id);
    setCheckNote('');
    try {
      const res = await webApi.checkWakafPayment(w.id);
      setCheckNote(res.data.message);
      if (res.data.paid || res.data.paymentStatus === 'expired') {
        await loadAll();
        setSelectedWakaf((prev) =>
          prev && prev.id === w.id
            ? { ...prev, paymentStatus: res.data.paymentStatus, providerIssuer: res.data.providerIssuer ?? prev.providerIssuer }
            : prev,
        );
      }
    } catch (err) {
      setCheckNote(err instanceof WebApiError ? err.message : 'Gagal memeriksa status pembayaran wakaf.');
    } finally {
      setCheckingId(null);
    }
  };

  const openFaraidhDetail = async (id: string) => {
    setFaraidhLoading(true);
    try {
      const res = await webApi.getFaraidhCaseById(id);
      setSelectedFaraidh(res.data);
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Gagal memuat detail pembagian faraidh.');
    } finally {
      setFaraidhLoading(false);
    }
  };

  const SUB_TABS: Array<{ id: SubTab; label: string; count: number; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'sedekah', label: 'Sedekah', count: donations.length, icon: Heart },
    { id: 'wakaf', label: 'Wakaf', count: wakafList.length, icon: Sparkles },
    { id: 'zakat', label: 'Zakat', count: zakatList.length, icon: Calculator },
    { id: 'faraidh', label: 'Faraidh', count: faraidhList.length, icon: Scale },
    { id: 'halal', label: 'Laporan Halal', count: halalReports.length, icon: ShieldCheck },
    { id: 'finance', label: 'Target Keuangan', count: financeGoals.length, icon: Target },
  ];

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Riwayat Transaksi &amp; Perhitungan Detail</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Klik <strong>Lihat Detail</strong> pada setiap item untuk membuka kwitansi, status pembayaran, atau rincian hasil perhitungan.
          </div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" disabled={loading} onClick={() => void loadAll()}>
          <RefreshCw size={13} /> Muat Ulang
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {SUB_TABS.map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`btn btn-sm ${sub === id ? 'btn-primary' : 'btn-outline'}`}
            style={{ borderRadius: 999 }}
            onClick={() => setSub(id)}
          >
            <Icon size={13} /> {label} ({count})
          </button>
        ))}
      </div>

      {error ? (
        <div className="badge badge-danger" style={{ padding: 10, borderRadius: 10, width: '100%' }}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
          <span className="typing-dots"><span /><span /><span /></span>
          <p style={{ marginTop: 8, fontSize: 13 }}>Memuat riwayat detail dari database...</p>
        </div>
      ) : null}

      {/* SEDEKAH */}
      {!loading && sub === 'sedekah' ? (
        donations.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada riwayat donasi Smart Sedekah</div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 14px' }}>
              Pilih kampanye kebaikan, baca rincian alokasi dana, dan pantau kwitansi Anda di sini.
            </p>
            <Link to="/sedekah" className="btn btn-primary btn-sm">Jelajahi Kampanye Sedekah</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {donations.map((d) => {
              const st = statusMeta(d.paymentStatus);
              return (
                <div key={d.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: 14.5 }}>{d.campaignTitle}</strong>
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Ref: <code>{d.paymentReference}</code> · {new Date(d.createdAt).toLocaleString('id-ID')}
                    </div>
                    {d.doaMessage ? (
                      <div style={{ fontSize: 12.5, fontStyle: 'italic', color: 'var(--text-secondary)', marginTop: 4 }}>
                        “{d.doaMessage}”
                      </div>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--primary)' }}>{fmtRp(d.amountIdr)}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {d.isAnonymous ? 'Hamba Allah' : 'Nama Ditampilkan'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setCheckNote('');
                        setSelectedDonation(d);
                      }}
                    >
                      <Eye size={13} /> Detail
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* WAKAF */}
      {!loading && sub === 'wakaf' ? (
        wakafList.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada catatan Smart Wakaf</div>
            <Link to="/wakaf" className="btn btn-primary btn-sm">Buka Smart Wakaf</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {wakafList.map((w) => {
              const st = statusMeta(w.paymentStatus);
              return (
                <div key={w.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{w.projectTitle}</strong>
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                      Ref: <code>{w.wakafReference}</code> · {new Date(w.createdAt).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong style={{ color: 'var(--primary)', fontSize: 15 }}>{fmtRp(w.amountIdr)}</strong>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedWakaf(w)}>
                      <Eye size={13} /> Detail
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* ZAKAT */}
      {!loading && sub === 'zakat' ? (
        zakatList.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada riwayat perhitungan Smart Zakat</div>
            <Link to="/modules/zakat" className="btn btn-primary btn-sm">Hitung Zakat Sekarang</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {zakatList.map((z) => (
              <div key={z.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>Zakat {z.zakatType[0].toUpperCase() + z.zakatType.slice(1)}</strong>
                    <span className={`badge ${z.isObligatory ? 'badge-emerald' : 'badge-warning'}`}>
                      {z.isObligatory ? 'Wajib Zakat' : 'Belum Wajib'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {new Date(z.createdAt).toLocaleString('id-ID')} · Nisab {fmtRp(z.nisabThresholdIdr)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ color: 'var(--primary)', fontSize: 15 }}>{fmtRp(z.zakatAmountIdr)}</strong>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedZakat(z)}>
                    <Eye size={13} /> Detail
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* FARAIDH */}
      {!loading && sub === 'faraidh' ? (
        faraidhList.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada riwayat simulasi Smart Faraidh</div>
            <Link to="/modules/faraidh" className="btn btn-primary btn-sm">Buka Kalkulator Faraidh</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {faraidhList.map((f) => (
              <div key={f.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{f.caseLabel}</strong>
                    {f.awlApplied ? <span className="badge badge-warning">Awl</span> : null}
                    {f.raddApplied ? <span className="badge badge-info">Radd</span> : null}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {new Date(f.createdAt).toLocaleString('id-ID')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ color: 'var(--primary)', fontSize: 15 }}>{fmtRp(f.estateAmountIdr)}</strong>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={faraidhLoading}
                    onClick={() => void openFaraidhDetail(f.id)}
                  >
                    <Eye size={13} /> Rincian Ahli Waris
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* HALAL REPORTS */}
      {!loading && sub === 'halal' ? (
        halalReports.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada laporan produk halal yang diajukan</div>
            <Link to="/modules/halal" className="btn btn-primary btn-sm">Cek / Laporkan Produk Halal</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {halalReports.map((r) => {
              const st = statusMeta(r.reviewStatus);
              return (
                <div key={r.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <strong>{r.productName}</strong>
                    <span className={`badge ${st.cls}`}>{st.label}</span>
                  </div>
                  {r.claimedCertificateNumber ? (
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      No. sertifikat kemasan: <code>{r.claimedCertificateNumber}</code>
                    </div>
                  ) : null}
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{r.notes}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Diajukan {new Date(r.createdAt).toLocaleString('id-ID')}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* FINANCE GOALS */}
      {!loading && sub === 'finance' ? (
        financeGoals.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Belum ada target keuangan syariah tersimpan</div>
            <Link to="/modules/finance" className="btn btn-primary btn-sm">Buat Target Keuangan</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {financeGoals.map((g) => (
              <div key={g.id} style={{ padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{g.title}</strong>
                  <span className="badge badge-emerald">{g.progressPercent}%</span>
                </div>
                <div className="progress-track" style={{ margin: '8px 0' }}>
                  <div className="progress-fill" style={{ width: `${g.progressPercent}%` }} />
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Terkumpul <strong>{fmtRp(g.savedAmountIdr)}</strong> dari <strong>{fmtRp(g.targetAmountIdr)}</strong> · Durasi {g.targetMonths} bulan · Saran nabung <strong>{fmtRp(g.recommendedMonthlyIdr)}/bulan</strong>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* MODAL DETAIL DONASI / KWITANSI */}
      {selectedDonation ? createPortal(
        <div className="modal-backdrop" style={{ zIndex: 9999 }} onClick={() => setSelectedDonation(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Detail &amp; Kwitansi Donasi</h3>
              <button type="button" className="icon-btn" onClick={() => setSelectedDonation(null)}><X size={16} /></button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className={`badge ${statusMeta(selectedDonation.paymentStatus).cls}`}>
                {statusMeta(selectedDonation.paymentStatus).label}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyRef(selectedDonation.paymentReference)}>
                <code>{selectedDonation.paymentReference}</code>
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </div>

            <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--text-muted)' }}>Kampanye</span>
                <strong style={{ textAlign: 'right' }}>{selectedDonation.campaignTitle}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Nominal Pokok</span>
                <span>{fmtRp(selectedDonation.baseAmountIdr ?? selectedDonation.amountIdr)}</span>
              </div>
              {(selectedDonation.uniqueCode ?? 0) > 0 ? (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Kode Unik</span>
                  <span>+ {fmtRp(selectedDonation.uniqueCode ?? 0)}</span>
                </div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                <strong>Total Donasi</strong>
                <strong style={{ color: 'var(--primary)', fontSize: 17 }}>{fmtRp(selectedDonation.amountIdr)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Metode</span>
                <span>
                  {selectedDonation.paymentProvider === 'shopeepay_gateway'
                    ? 'QRIS Otomatis (ShopeePay)'
                    : selectedDonation.paymentProvider === 'qris_static'
                      ? 'QRIS Dinamis'
                      : 'Gateway Webhook'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Penampilan Nama</span>
                <span>{selectedDonation.isAnonymous ? 'Hamba Allah (Anonim)' : 'Nama Ditampilkan'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--text-muted)' }}>Status Penyaluran</span>
                <span style={{ textAlign: 'right' }}>{disbursementLabel(selectedDonation.disbursementStatus)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Waktu Dibuat</span>
                <span>{new Date(selectedDonation.createdAt).toLocaleString('id-ID')}</span>
              </div>
              {selectedDonation.paidAt ? (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Waktu Terverifikasi</span>
                  <span>{new Date(selectedDonation.paidAt).toLocaleString('id-ID')}</span>
                </div>
              ) : null}
              {selectedDonation.providerIssuer ? (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Issuer / Aplikasi</span>
                  <span>{selectedDonation.providerIssuer}</span>
                </div>
              ) : null}
              {selectedDonation.doaMessage ? (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                  Doa: “{selectedDonation.doaMessage}”
                </div>
              ) : null}
            </div>

            {selectedDonation.paymentStatus === 'pending' && (selectedDonation.qrisUrl || selectedDonation.qrisPayload) ? (
              <div style={{ marginTop: 12 }}>
                <QrisDisplayCard
                  qrisUrl={selectedDonation.qrisUrl}
                  qrisPayload={selectedDonation.qrisPayload}
                  size={190}
                />
              </div>
            ) : null}

            {checkNote ? (
              <div className="badge badge-info" style={{ padding: 10, borderRadius: 10, width: '100%', marginTop: 10 }}>
                {checkNote}
              </div>
            ) : null}

            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              {selectedDonation.paymentStatus === 'pending' ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1 }}
                  disabled={checkingId === selectedDonation.id}
                  onClick={() => void handleCheckDonation(selectedDonation)}
                >
                  <QrCode size={14} /> {checkingId === selectedDonation.id ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                </button>
              ) : null}
              <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => window.print()}>
                <Printer size={14} /> Cetak
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedDonation(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {/* MODAL DETAIL WAKAF */}
      {selectedWakaf ? createPortal(
        <div className="modal-backdrop" style={{ zIndex: 9999 }} onClick={() => setSelectedWakaf(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Detail Catatan Wakaf</h3>
              <button type="button" className="icon-btn" onClick={() => setSelectedWakaf(null)}><X size={16} /></button>
            </div>
            <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Referensi</span><code>{selectedWakaf.wakafReference}</code></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>Proyek</span><strong style={{ textAlign: 'right' }}>{selectedWakaf.projectTitle}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Nominal</span><strong style={{ color: 'var(--primary)' }}>{fmtRp(selectedWakaf.amountIdr)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Status</span><span className={`badge ${statusMeta(selectedWakaf.paymentStatus).cls}`}>{statusMeta(selectedWakaf.paymentStatus).label}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Sertifikat Wakaf</span><span>{selectedWakaf.certificateEligible ? 'Layak Sertifikat (≥ Rp 1.000.000)' : 'Wakaf Uang Reguler'}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tanggal</span><span>{new Date(selectedWakaf.createdAt).toLocaleString('id-ID')}</span></div>
              {selectedWakaf.wakifDoa ? (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontStyle: 'italic' }}>
                  Doa/Niat: “{selectedWakaf.wakifDoa}”
                </div>
              ) : null}
            </div>
            {selectedWakaf.paymentStatus === 'pending' && (selectedWakaf.qrisUrl || selectedWakaf.qrisPayload) ? (
              <div style={{ marginTop: 12 }}>
                <QrisDisplayCard
                  qrisUrl={selectedWakaf.qrisUrl}
                  qrisPayload={selectedWakaf.qrisPayload}
                  size={190}
                />
              </div>
            ) : null}
            {checkNote ? (
              <div className="badge badge-info" style={{ padding: 10, borderRadius: 10, width: '100%', marginTop: 10 }}>
                {checkNote}
              </div>
            ) : null}
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              {selectedWakaf.paymentStatus === 'pending' ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1 }}
                  disabled={checkingId === selectedWakaf.id}
                  onClick={() => void handleCheckWakaf(selectedWakaf)}
                >
                  <QrCode size={14} /> {checkingId === selectedWakaf.id ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                </button>
              ) : null}
              {selectedWakaf.projectSlug ? (
                <Link to={`/wakaf/${selectedWakaf.projectSlug}`} className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setSelectedWakaf(null)}>
                  Buka Proyek
                </Link>
              ) : null}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedWakaf(null)}>Tutup</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {/* MODAL DETAIL ZAKAT */}
      {selectedZakat ? createPortal(
        <div className="modal-backdrop" style={{ zIndex: 9999 }} onClick={() => setSelectedZakat(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Rincian Perhitungan Zakat</h3>
              <button type="button" className="icon-btn" onClick={() => setSelectedZakat(null)}><X size={16} /></button>
            </div>
            <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Jenis Zakat</span><strong style={{ textTransform: 'capitalize' }}>{selectedZakat.zakatType}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Status</span><span className={`badge ${selectedZakat.isObligatory ? 'badge-emerald' : 'badge-warning'}`}>{selectedZakat.isObligatory ? 'Wajib Zakat' : 'Belum Wajib'}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Nisab Acuan</span><span>{fmtRp(selectedZakat.nisabThresholdIdr)}</span></div>
              {selectedZakat.rateDescription ? (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tarif</span><span>{selectedZakat.rateDescription}</span></div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                <strong>Total Zakat</strong>
                <strong style={{ color: 'var(--primary)', fontSize: 18 }}>{fmtRp(selectedZakat.zakatAmountIdr)}</strong>
              </div>
              <div style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>{selectedZakat.explanation}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {new Date(selectedZakat.createdAt).toLocaleString('id-ID')} {selectedZakat.referenceVersion ? `· Acuan: ${selectedZakat.referenceVersion}` : ''}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {/* MODAL DETAIL FARAIDH */}
      {selectedFaraidh ? createPortal(
        <div className="modal-backdrop" style={{ zIndex: 9999 }} onClick={() => setSelectedFaraidh(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0 }}>{selectedFaraidh.caseLabel}</h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Harta Bersih: <strong>{fmtRp(selectedFaraidh.resultSnapshot.estateAmountIdr ?? 0)}</strong> · {selectedFaraidh.referenceSource}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedFaraidh(null)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              {selectedFaraidh.resultSnapshot.awlApplied ? <span className="badge badge-warning">Awl Diterapkan</span> : null}
              {selectedFaraidh.resultSnapshot.raddApplied ? <span className="badge badge-info">Radd Diterapkan</span> : null}
            </div>
            <div className="table-wrap">
              <table className="siraj-table">
                <thead>
                  <tr>
                    <th>Ahli Waris</th>
                    <th>Status</th>
                    <th>Bagian</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedFaraidh.resultSnapshot.shares ?? []).map((s) => (
                    <tr key={s.heirKey}>
                      <td><strong>{s.label}</strong> ({s.count} org)</td>
                      <td>{s.status}</td>
                      <td>{s.finalFraction} ({s.percentage}%)</td>
                      <td><strong>{fmtRp(s.totalAmountIdr)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {selectedFaraidh.resultSnapshot.notes?.length ? (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'var(--bg-soft)', fontSize: 12.5, lineHeight: 1.55 }}>
                {selectedFaraidh.resultSnapshot.notes.map((n, i) => <div key={i}>• {n}</div>)}
              </div>
            ) : null}
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
};
