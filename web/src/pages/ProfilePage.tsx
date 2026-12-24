import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Award,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  History,
  Leaf,
  Lock,
  LogOut,
  Monitor,
  ReceiptText,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import { GeometricOrnament } from '../components/RubElHizb';
import { ProfileTransactionsTab } from '../components/ProfileTransactionsTab';
import { RegionCityPicker } from '../components/RegionCityPicker';
import { SirajSession, webApi, WebApiError } from '../services/api';

interface Props {
  session: SirajSession | null;
  onSessionChange: (next: SirajSession | null) => void;
}

const ACTIVITY_MODULES = [
  { id: 'all', label: 'Semua' },
  { id: 'auth', label: 'Login & MFA' },
  { id: 'users', label: 'Profil' },
  { id: 'smart-sedekah', label: 'Sedekah' },
  { id: 'smart-zakat', label: 'Zakat' },
  { id: 'smart-accounting', label: 'Accounting' },
  { id: 'smart-muhasabah', label: 'Muhasabah' },
  { id: 'green-islam', label: 'Green Islam' },
];

function compressImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Pilih file gambar berformat JPEG, PNG, atau WebP.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ukuran gambar maksimal 10 MB sebelum dikompresi.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (dataUrl.length > 220_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const ACTIVITY_LABELS: Record<string, { title: string; desc: string }> = {
  LOGIN_SUCCESS: { title: 'Berhasil Masuk Akun', desc: 'Sesi login terverifikasi aman pada perangkat.' },
  LOGIN_FAILED: { title: 'Percobaan Masuk Gagal', desc: 'Kata sandi atau kode verifikasi tidak cocok.' },
  REGISTER_SUCCESS: { title: 'Pendaftaran Akun Baru', desc: 'Akun SIRAJ berhasil didaftarkan.' },
  LOGOUT: { title: 'Keluar Akun', desc: 'Sesi login pada perangkat diakhiri.' },
  MFA_ENABLED: { title: '2FA Authenticator Diaktifkan', desc: 'Akun kini dilindungi kode TOTP 6 digit.' },
  PROFILE_UPDATED: { title: 'Profil Diperbarui', desc: 'Nama, bio, atau preferensi kota telah disimpan.' },
  AVATAR_UPDATED: { title: 'Foto Profil Diperbarui', desc: 'Gambar profil baru berhasil disimpan.' },
  AVATAR_REMOVED: { title: 'Foto Profil Dihapus', desc: 'Avatar dikembalikan ke inisial nama.' },
  DONATION_INTENT_CREATED: { title: 'Membuat Permintaan Sedekah', desc: 'Nomor referensi donasi baru dibuat & menunggu verifikasi.' },
  DONATION_PAYMENT_STATUS_VERIFIED: { title: 'Pembayaran Sedekah Terverifikasi', desc: 'Dana donasi resmi terkonfirmasi oleh gateway pembayaran.' },
  WAKAF_CONTRIBUTION_CREATED: { title: 'Mencatat Niat Wakaf', desc: 'Referensi kontribusi wakaf uang dicatat di database.' },
  ZAKAT_CALCULATED: { title: 'Menghitung Smart Zakat', desc: 'Hasil perhitungan nisab & zakat tersimpan di riwayat.' },
  FARAIDH_CALCULATED: { title: 'Menghitung Smart Faraidh', desc: 'Simulasi pembagian waris tersimpan di riwayat.' },
  TRANSACTION_CREATED: { title: 'Mencatat Transaksi Kas', desc: 'Entri baru ditambahkan ke buku besar Smart Accounting.' },
  TRANSACTION_REVERSED: { title: 'Jurnal Pembalik Dibuat', desc: 'Koreksi transaksi dilakukan secara transparan (immutable).' },
  JOURNAL_CREATED: { title: 'Menulis Jurnal Muhasabah', desc: 'Refleksi harian disimpan terenkripsi AES-256-GCM.' },
  GREEN_ACTION_LOGGED: { title: 'Mencatat Aksi Green Islam', desc: 'Aktivitas ramah lingkungan dikonversi menjadi Eco Points.' },
  HALAL_PRODUCT_REPORTED: { title: 'Melaporkan Produk Halal', desc: 'Laporan diajukan untuk peninjauan sertifikat resmi.' },
  QUIZ_SUBMITTED: { title: 'Menyelesaikan Kuis Moderasi', desc: 'Jawaban kuis wasathiyah dinilai dan poin ditambahkan.' },
  VOLUNTEER_REGISTERED: { title: 'Mendaftar Relawan', desc: 'Pendaftaran kegiatan sosial & nomor seri tercatat.' },
};

function describeActivity(action: string, moduleName: string) {
  return (
    ACTIVITY_LABELS[action] || {
      title: action
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase()),
      desc: `Aktivitas pada modul ${moduleName}.`,
    }
  );
}

export const ProfilePage: React.FC<Props> = ({ session, onSessionChange }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<'profile' | 'transactions' | 'activity' | 'security'>(
    initialTabParam === 'transactions' || initialTabParam === 'activity' || initialTabParam === 'security'
      ? initialTabParam
      : 'profile',
  );
  const [txCounts, setTxCounts] = useState({ donations: 0, wakaf: 0, zakat: 0, faraidh: 0 });
  const [dragging, setDragging] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [profileUser, setProfileUser] = useState<SirajSession['user'] | null>(session?.user ?? null);
  const [name, setName] = useState(session?.user.name || '');
  const [displayName, setDisplayName] = useState(session?.user.name || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Jakarta');
  const [bio, setBio] = useState('');

  const [security, setSecurity] = useState<Awaited<ReturnType<typeof webApi.getUserSecurity>>['data'] | null>(null);
  const [stats, setStats] = useState({ ecoPoints: 0, txCount: 0, journals: 0, badges: 0 });

  // Activity History State
  const [activityModule, setActivityModule] = useState('all');
  const [activityItems, setActivityItems] = useState<Awaited<ReturnType<typeof webApi.getMyActivity>>['data']['items']>([]);
  const [activityPage, setActivityPage] = useState(1);
  const [activityTotalPages, setActivityTotalPages] = useState(1);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityLoading, setActivityLoading] = useState(false);

  // 2FA Authenticator Setup State
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);

  const syncSessionUser = useCallback(
    (updated: SirajSession['user']) => {
      if (!session) return;
      onSessionChange({
        ...session,
        user: {
          ...session.user,
          name: updated.name,
          role: updated.role,
          profileImage: updated.profileImage,
          mfaEnabled: updated.mfaEnabled,
          emailVerified: updated.emailVerified,
        },
      });
    },
    [session, onSessionChange],
  );

  const loadProfile = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [pRes, sRes, gRes, tRes, jRes, mRes] = await Promise.allSettled([
        webApi.getProfile(),
        webApi.getUserSecurity(),
        webApi.getGreenSummary(),
        webApi.getTransactions(),
        webApi.getJournals(),
        webApi.getModerationProgress(),
      ]);

      if (pRes.status === 'fulfilled') {
        const u = pRes.value.data;
        setProfileUser(u);
        setName(u.name || '');
        setDisplayName(u.profile?.displayName || u.name || '');
        setPhone(u.profile?.phone || '');
        setBio(u.profile?.bio || '');
        setCity(u.profile?.preferences?.city || 'Jakarta');
        syncSessionUser(u);
      }
      if (sRes.status === 'fulfilled') setSecurity(sRes.value.data);
      setStats({
        ecoPoints: gRes.status === 'fulfilled' ? gRes.value.data.totalEcoPoints : 0,
        txCount: tRes.status === 'fulfilled' ? tRes.value.data.items.length : 0,
        journals: jRes.status === 'fulfilled' ? jRes.value.data.stats.totalEntries : 0,
        badges: mRes.status === 'fulfilled' ? mRes.value.data.badges.length : 0,
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken]);

  const loadActivity = useCallback(
    async (page = 1, module = activityModule, append = false) => {
      if (!session) return;
      setActivityLoading(true);
      try {
        const res = await webApi.getMyActivity(page, 12, module);
        setActivityItems((prev) => (append ? [...prev, ...res.data.items] : res.data.items));
        setActivityPage(res.data.pagination.page);
        setActivityTotalPages(Math.max(1, res.data.pagination.totalPages));
        setActivityTotal(res.data.pagination.total);
      } catch (err) {
        setNotice({
          ok: false,
          text: err instanceof WebApiError ? err.message : 'Gagal memuat riwayat aktivitas.',
        });
      } finally {
        setActivityLoading(false);
      }
    },
    [session, activityModule],
  );

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (tab === 'activity' && session) {
      void loadActivity(1, activityModule, false);
    }
  }, [tab, activityModule, session, loadActivity]);

  if (!session) {
    return (
      <div className="app-container" style={{ maxWidth: 480, marginTop: 48, paddingBottom: 60 }}>
        <div className="card animate-fade-up" style={{ textAlign: 'center', padding: 34 }}>
          <div className="badge badge-emerald" style={{ marginBottom: 12 }}>
            <User size={13} /> Profil Pengguna
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: 24 }}>Masuk untuk Melihat Profil</h1>
          <p style={{ margin: '0 0 20px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Unggah foto profil, pantau riwayat aktivitas, dan aktifkan 2FA Authenticator di akun SIRAJ Anda.
          </p>
          <Link to="/login?next=/profile" className="btn btn-primary" style={{ width: '100%' }}>
            Masuk / Daftar Sekarang
          </Link>
        </div>
      </div>
    );
  }

  const handleFilePicked = async (file: File | undefined | null) => {
    if (!file) return;
    setNotice(null);
    setAvatarBusy(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      const res = await webApi.uploadAvatar(dataUrl);
      setProfileUser(res.data);
      syncSessionUser(res.data);
      setNotice({ ok: true, text: 'Foto profil berhasil diperbarui!' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal mengunggah foto profil.',
      });
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setNotice(null);
    setAvatarBusy(true);
    try {
      const res = await webApi.removeAvatar();
      setProfileUser(res.data);
      syncSessionUser(res.data);
      setNotice({ ok: true, text: 'Foto profil berhasil dihapus.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Gagal menghapus foto profil.',
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      const res = await webApi.updateProfile({
        name: name.trim(),
        displayName: displayName.trim() || name.trim(),
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        preferences: { city },
      });
      setProfileUser(res.data);
      syncSessionUser(res.data);
      setNotice({ ok: true, text: 'Profil berhasil disimpan & tercatat aman di riwayat aktivitas!' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Gagal menyimpan perubahan profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setNotice(null);
    setMfaBusy(true);
    try {
      const res = await webApi.setupMfa();
      setMfaSecret(res.data.secret);
      // Generate QR code 100% locally in browser — secret NEVER leaves to any external QR service!
      const qrData = await QRCode.toDataURL(res.data.otpAuthUrl, {
        width: 220,
        margin: 2,
        color: { dark: '#064E3B', light: '#FFFFFF' },
      });
      setMfaQrDataUrl(qrData);
      setMfaCodeInput('');
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Gagal memulai pengaturan 2FA Authenticator.',
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (mfaCodeInput.trim().length !== 6) {
      setNotice({ ok: false, text: 'Masukkan 6 digit kode dari aplikasi Authenticator Anda.' });
      return;
    }
    setMfaBusy(true);
    try {
      await webApi.enableMfa(mfaCodeInput.trim());
      setMfaSecret(null);
      setMfaQrDataUrl(null);
      setMfaCodeInput('');
      setNotice({
        ok: true,
        text: 'Alhamdulillah! 2FA Authenticator (TOTP) berhasil diaktifkan pada akun Anda.',
      });
      await loadProfile();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Kode 6 digit tidak valid atau kedaluwarsa.',
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!mfaSecret) return;
    try {
      await navigator.clipboard.writeText(mfaSecret);
      setSecretCopied(true);
      setTimeout(() => setSecretCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleRevokeSession = async (sessionId: string, isCurrent: boolean) => {
    setNotice(null);
    try {
      await webApi.revokeSession(sessionId, false);
      if (isCurrent) {
        onSessionChange(null);
        navigate('/login');
        return;
      }
      setNotice({ ok: true, text: 'Sesi perangkat berhasil dicabut.' });
      const sRes = await webApi.getUserSecurity();
      setSecurity(sRes.data);
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Gagal mencabut sesi perangkat.',
      });
    }
  };

  const handleRevokeAllSessions = async () => {
    setNotice(null);
    try {
      await webApi.revokeSession(undefined, true);
      onSessionChange(null);
      navigate('/login');
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof WebApiError ? err.message : 'Gagal keluar dari semua perangkat.',
      });
    }
  };

  const handleLogout = async () => {
    try {
      await webApi.logout();
    } catch {
      // clear locally anyway
    }
    onSessionChange(null);
    navigate('/');
  };

  const avatarSrc = profileUser?.profileImage || null;
  const initial = (profileUser?.name || session.user.name || 'S').slice(0, 1).toUpperCase();
  const isMfaEnabled = Boolean(security?.mfaEnabled ?? profileUser?.mfaEnabled);

  return (
    <div className="app-container" style={{ maxWidth: 1020, marginTop: 22, paddingBottom: 56 }}>
      {/* Hero Profile Header with Interactive Avatar Uploader */}
      <section className="hero animate-fade-up" style={{ padding: 34, marginTop: 0 }}>
        <GeometricOrnament size={300} className="hero-ornament spin-slow" />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 24,
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
            <div
              onClick={() => !avatarBusy && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFilePicked(e.dataTransfer.files?.[0]);
              }}
              title="Klik atau seret gambar untuk mengubah foto profil"
              style={{
                position: 'relative',
                width: 112,
                height: 112,
                borderRadius: '50%',
                border: dragging ? '3px dashed #F2D06B' : '3px solid rgba(242,208,107,0.85)',
                background: 'rgba(255,255,255,0.16)',
                overflow: 'hidden',
                cursor: avatarBusy ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 12px 30px rgba(0,0,0,0.28)',
                transition: 'transform 0.2s ease',
                transform: dragging ? 'scale(1.06)' : 'scale(1)',
                flexShrink: 0,
              }}
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={profileUser?.name || 'Avatar'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span style={{ fontSize: 44, fontWeight: 800, color: '#F8E4A3' }}>{initial}</span>
              )}

              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: avatarBusy ? 'rgba(3,38,29,0.72)' : 'rgba(3,38,29,0.38)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  color: '#fff',
                  fontSize: 10.5,
                  fontWeight: 800,
                  opacity: avatarBusy || dragging ? 1 : 0,
                  transition: 'opacity 0.2s ease',
                }}
                className="avatar-hover-overlay"
              >
                <Camera size={20} />
                <span>{avatarBusy ? 'Mengunggah...' : 'Ganti Foto'}</span>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => void handleFilePicked(e.target.files?.[0])}
            />

            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                <span className="hero-chip">{(profileUser?.role || 'user').toUpperCase()}</span>
                {profileUser?.emailVerified ? (
                  <span className="badge" style={{ background: 'rgba(16,185,129,0.28)', color: '#ECFDF5', border: '1px solid rgba(167,243,208,0.4)' }}>
                    <CheckCircle2 size={11} /> Email Terverifikasi
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setTab('security')}
                  className="badge"
                  style={{
                    border: 'none',
                    cursor: 'pointer',
                    background: isMfaEnabled ? 'rgba(16,185,129,0.32)' : 'rgba(0,0,0,0.28)',
                    color: '#F8E4A3',
                  }}
                >
                  <ShieldCheck size={11} /> {isMfaEnabled ? '2FA Aktif' : 'Aktifkan 2FA'}
                </button>
              </div>
              <h1 style={{ margin: '0 0 4px', fontSize: 28 }}>{profileUser?.name || session.user.name}</h1>
              <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>{profileUser?.email || session.user.email}</div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  disabled={avatarBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={13} /> {avatarBusy ? 'Memproses...' : avatarSrc ? 'Ganti Foto Profil' : 'Unggah Foto Profil'}
                </button>
                {avatarSrc ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={avatarBusy}
                    onClick={() => void handleRemoveAvatar()}
                    style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}
                  >
                    <Trash2 size={13} /> Hapus Foto
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void handleLogout()}
            style={{ background: 'rgba(0,0,0,0.26)', color: '#FEE2E2', borderColor: 'rgba(254,226,226,0.3)' }}
          >
            <LogOut size={14} /> Keluar Akun
          </button>
        </div>
      </section>

      {notice ? (
        <div
          className="card animate-fade-up"
          style={{
            marginTop: 18,
            padding: '12px 16px',
            background: notice.ok ? 'var(--primary-soft)' : 'var(--danger-soft)',
            color: notice.ok ? 'var(--primary)' : 'var(--danger)',
            fontWeight: 700,
            fontSize: 13.5,
          }}
        >
          {notice.text}
        </div>
      ) : null}

      {/* Interactive Stats Row */}
      <div className="grid-4" style={{ marginTop: 18 }}>
        {[
          { label: 'Eco Points', value: stats.ecoPoints, icon: Leaf, cls: 'badge-emerald' },
          { label: 'Transaksi Kas', value: stats.txCount, icon: Wallet, cls: 'badge-info' },
          { label: 'Jurnal Muhasabah', value: stats.journals, icon: Sparkles, cls: 'badge-gold' },
          { label: 'Badge Moderasi', value: stats.badges, icon: Award, cls: 'badge-warning' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="card" style={{ padding: 18 }}>
              <span className={`badge ${item.cls}`}>
                <Icon size={12} /> {item.label}
              </span>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{loading ? '–' : item.value}</div>
            </div>
          );
        })}
      </div>

      {/* 4 Interactive Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 22, marginBottom: 16 }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'profile' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: 999 }}
          onClick={() => setTab('profile')}
        >
          <User size={14} /> Edit Profil
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'transactions' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: 999 }}
          onClick={() => setTab('transactions')}
        >
          <ReceiptText size={14} /> Riwayat Transaksi &amp; Fitur
          {txCounts.donations + txCounts.wakaf + txCounts.zakat + txCounts.faraidh > 0
            ? ` (${txCounts.donations + txCounts.wakaf + txCounts.zakat + txCounts.faraidh})`
            : ''}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'activity' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: 999 }}
          onClick={() => setTab('activity')}
        >
          <History size={14} /> Log Aktivitas Akun
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'security' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: 999 }}
          onClick={() => setTab('security')}
        >
          <Lock size={14} /> Keamanan &amp; 2FA ({security?.activeSessionsCount ?? 0})
        </button>
      </div>

      {/* TAB 2: RIWAYAT TRANSAKSI & FITUR DETAIL */}
      {tab === 'transactions' ? (
        <ProfileTransactionsTab
          initialSub={searchParams.get('sub')}
          onCountsChange={setTxCounts}
        />
      ) : null}

      {/* TAB 1: EDIT PROFIL */}
      {tab === 'profile' ? (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Tips: Anda juga bisa langsung <strong>klik atau drag &amp; drop gambar</strong> (JPEG/PNG/WebP) ke lingkaran foto di atas — gambar otomatis dipotong kotak rapi &amp; dikompresi!
          </div>
          <div className="grid-2">
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Nama Lengkap
              <input className="input" style={{ marginTop: 5 }} required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Nama Tampilan
              <input className="input" style={{ marginTop: 5 }} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </label>
          </div>
          <div className="grid-2">
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Nomor Telepon (Opsional)
              <input className="input" style={{ marginTop: 5 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+628..." />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Kota / Kabupaten Jadwal Salat Default
              <div>
                <RegionCityPicker
                  valueLabel={city}
                  variant="input"
                  onSelect={(loc) => setCity(loc.label)}
                />
              </div>
            </label>
          </div>
          <label style={{ fontSize: 12.5, fontWeight: 700 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Bio Singkat</span>
              <span style={{ color: 'var(--text-muted)' }}>{bio.length}/280</span>
            </span>
            <textarea
              className="textarea"
              style={{ marginTop: 5 }}
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Ceritakan singkat tentang diri atau niat kebaikan Anda..."
            />
          </label>
          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
            </button>
          </div>
        </form>
      ) : null}

      {/* TAB 2: RIWAYAT AKTIVITAS */}
      {tab === 'activity' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Riwayat Aktivitas Akun</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Tercatat permanen &amp; terverifikasi rantai hash HMAC-SHA256 ({activityTotal} aktivitas).
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={activityLoading}
              onClick={() => void loadActivity(1, activityModule, false)}
            >
              <RefreshCw size={13} /> Muat Ulang
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ACTIVITY_MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`btn btn-sm ${activityModule === m.id ? 'btn-primary' : 'btn-outline'}`}
                style={{ borderRadius: 999 }}
                onClick={() => setActivityModule(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {activityLoading && activityItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
              Memuat riwayat aktivitas...
            </div>
          ) : activityItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
              Belum ada aktivitas pada kategori ini.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activityItems.map((item) => {
                const readable = describeActivity(item.action, item.module);
                return (
                  <div
                    key={item.activityId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      padding: '12px 14px',
                      borderRadius: 14,
                      background: 'var(--bg-soft)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                        {readable.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {readable.desc}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                        Modul: <strong>{item.module}</strong> · {new Date(item.serverTimestamp).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className={`badge ${
                          item.status === 'success'
                            ? 'badge-emerald'
                            : item.status === 'denied'
                              ? 'badge-warning'
                              : 'badge-danger'
                        }`}
                      >
                        {item.status === 'success' ? 'BERHASIL' : item.status === 'denied' ? 'DITOLAK' : 'GAGAL'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activityPage < activityTotalPages ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={activityLoading}
              onClick={() => void loadActivity(activityPage + 1, activityModule, true)}
            >
              {activityLoading ? 'Memuat...' : 'Muat Lebih Banyak'}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* TAB 3: KEAMANAN, 2FA AUTHENTICATOR & SESI AKTIF */}
      {tab === 'security' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 2FA Authenticator Card */}
          <div className="card" style={{ borderLeft: `4px solid ${isMfaEnabled ? 'var(--primary)' : 'var(--accent)'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Smartphone size={18} color="var(--primary)" />
                  <h2 style={{ margin: 0, fontSize: 18 }}>Verifikasi 2 Langkah (2FA Authenticator)</h2>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55, maxWidth: 620 }}>
                  {isMfaEnabled
                    ? 'Akun Anda sudah dilindungi kode TOTP 6 digit dari aplikasi Authenticator. Saat login di perangkat baru, kotak MFA otomatis muncul.'
                    : 'Tambahkan lapisan keamanan ekstra menggunakan Google Authenticator, Authy, atau Microsoft Authenticator. QR code dibuat langsung di browser Anda secara aman.'}
                </p>
              </div>
              <span className={`badge ${isMfaEnabled ? 'badge-emerald' : 'badge-warning'}`}>
                {isMfaEnabled ? 'AKTIF' : 'BELUM AKTIF'}
              </span>
            </div>

            {!isMfaEnabled && !mfaSecret ? (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={mfaBusy}
                  onClick={() => void handleStartMfaSetup()}
                >
                  <ShieldCheck size={15} />
                  {mfaBusy ? 'Menyiapkan QR...' : 'Aktifkan 2FA Authenticator'}
                </button>
              </div>
            ) : null}

            {!isMfaEnabled && mfaSecret && mfaQrDataUrl ? (
              <div
                className="animate-fade-up"
                style={{
                  marginTop: 18,
                  padding: 18,
                  borderRadius: 18,
                  background: 'var(--bg-soft)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 22,
                  alignItems: 'center',
                }}
              >
                <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 16, border: '1px solid var(--border)' }}>
                  <img src={mfaQrDataUrl} alt="QR Code 2FA SIRAJ" width={180} height={180} style={{ display: 'block' }} />
                </div>
                <form onSubmit={(e) => void handleEnableMfa(e)} style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                    1. Scan QR Code di samping dengan <strong>Google Authenticator</strong> / <strong>Authy</strong>.
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Atau salin kode manual:
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <code
                        style={{
                          flex: 1,
                          padding: '8px 12px',
                          borderRadius: 10,
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          fontSize: 13,
                          fontWeight: 700,
                          wordBreak: 'break-all',
                        }}
                      >
                        {mfaSecret}
                      </code>
                      <button type="button" className="icon-btn" onClick={() => void handleCopySecret()} title="Salin secret">
                        {secretCopied ? <Check size={15} /> : <Copy size={15} />}
                      </button>
                    </div>
                  </div>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>
                    2. Masukkan 6 digit kode dari aplikasi Authenticator:
                    <input
                      className="input"
                      style={{ marginTop: 6, textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800, maxWidth: 240 }}
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={mfaCodeInput}
                      onChange={(e) => setMfaCodeInput(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="000000"
                    />
                  </label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={mfaBusy}>
                      {mfaBusy ? 'Memverifikasi...' : 'Verifikasi & Aktifkan 2FA'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setMfaSecret(null);
                        setMfaQrDataUrl(null);
                        setMfaCodeInput('');
                      }}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
          </div>

          {security ? (
            <>
              <div className="grid-4">
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>HASHING</div>
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{security.protections.passwordHashing}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>ENKRIPSI JURNAL</div>
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{security.protections.dataEncryption}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>AUDIT LOG</div>
                  <div style={{ fontWeight: 800, marginTop: 4, fontSize: 13 }}>HMAC-SHA256</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>ROTASI TOKEN</div>
                  <div style={{ fontWeight: 800, marginTop: 4, color: 'var(--primary)' }}>Aktif</div>
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Perangkat &amp; Sesi Aktif</h3>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleRevokeAllSessions()}>
                    <LogOut size={13} /> Keluar Semua Perangkat
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {security.sessions.map((s) => (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        padding: 12,
                        borderRadius: 14,
                        background: 'var(--bg-soft)',
                        border: '1px solid var(--border)',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Monitor size={18} color="var(--primary)" />
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                            {s.deviceName}{' '}
                            {s.isCurrent ? <span className="badge badge-emerald">Perangkat Ini</span> : null}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {s.platform} · Terakhir aktif {new Date(s.lastUsedAt).toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => void handleRevokeSession(s.id, s.isCurrent)}
                      >
                        {s.isCurrent ? 'Keluar' : 'Cabut Sesi'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
              Memuat informasi keamanan akun...
            </div>
          )}
        </div>
      ) : null}

      <style>{`
        .avatar-hover-overlay:hover {
          opacity: 1 !important;
        }
      `}</style>
    </div>
  );
};
