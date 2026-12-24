import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { GeometricOrnament, SirajStarLogo } from '../components/RubElHizb';
import { SirajSession, webApi, WebApiError } from '../services/api';

type AuthMode = 'login' | 'otp' | 'register' | 'reset';

interface Props {
  session: SirajSession | null;
  onSessionChange: (next: SirajSession) => void;
}

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

export const LoginPage: React.FC<Props> = ({ session, onSessionChange }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get('next'));

  const [mode, setMode] = useState<AuthMode>(() =>
    searchParams.get('mode') === 'register' ? 'register' : 'login',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // MFA field stays COMPLETELY HIDDEN unless backend tells us this account has MFA enabled
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const mfaInputRef = useRef<HTMLInputElement>(null);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (session) {
      if (session.user.role === 'admin' || session.user.role === 'security_auditor') {
        navigate('/admin', { replace: true });
      } else {
        navigate(nextPath, { replace: true });
      }
    }
  }, [session, navigate, nextPath]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (mfaRequired) {
      setTimeout(() => mfaInputRef.current?.focus(), 60);
    }
  }, [mfaRequired]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setInfo('');
    setOtpCode('');
    setOtpSent(false);
    setMfaRequired(false);
    setMfaCode('');
  };

  const finishAuth = (user: SirajSession['user'], tokens: { accessToken: string; refreshToken: string }) => {
    onSessionChange({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user,
    });
    if (user.role === 'admin' || user.role === 'security_auditor') {
      navigate('/admin', { replace: true });
    } else {
      navigate(nextPath, { replace: true });
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mfaRequired && mfaCode.trim().length !== 6) {
      setError('Masukkan 6 digit kode verifikasi MFA dari aplikasi Authenticator Anda.');
      return;
    }

    setBusy(true);
    try {
      const res = await webApi.login(
        email.trim(),
        password,
        mfaRequired && mfaCode.trim() ? mfaCode.trim() : undefined,
      );
      finishAuth(res.data.user, res.data.tokens);
    } catch (err) {
      if (err instanceof WebApiError) {
        const lower = err.message.toLowerCase();
        if (lower.includes('mfa')) {
          if (!mfaRequired) {
            setMfaRequired(true);
            setInfo('Akun ini mengaktifkan verifikasi 2 langkah (MFA). Masukkan 6 digit kode dari aplikasi Authenticator Anda.');
            return;
          }
          setError(err.message);
          return;
        }
        setError(err.message);
      } else {
        setError('Gagal terhubung ke server SIRAJ. Pastikan server aktif dan coba lagi.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (purpose: 'login_otp' | 'password_reset' | 'email_verification') => {
    setError('');
    setInfo('');
    if (!email.trim() || !email.includes('@')) {
      setError('Masukkan alamat email yang valid terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const res = await webApi.sendEmailOtp(email.trim(), purpose);
      setOtpSent(true);
      setCooldown(45);
      setInfo(res.message || 'Kode OTP 6 digit telah dikirim ke email Anda.');
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Gagal mengirim kode OTP ke email.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.trim().length !== 6) {
      setError('Masukkan 6 digit kode OTP dari email Anda.');
      return;
    }
    setBusy(true);
    try {
      const res = await webApi.verifyEmailOtp({
        email: email.trim(),
        otp: otpCode.trim(),
        purpose: 'login_otp',
      });
      if (res.data.user && res.data.tokens) {
        finishAuth(res.data.user, res.data.tokens);
      }
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Kode OTP salah atau kedaluwarsa.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!otpSent) {
      setBusy(true);
      try {
        const res = await webApi.register({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        setOtpSent(true);
        setCooldown(45);
        setInfo(
          res.message ||
            'Kode OTP 6 digit telah dikirim ke email Anda. Verifikasi kode untuk menyelesaikan pendaftaran.',
        );
      } catch (err) {
        setError(err instanceof WebApiError ? err.message : 'Pendaftaran gagal.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (otpCode.trim().length !== 6) {
      setError('Masukkan 6 digit kode OTP yang dikirim ke email Anda.');
      return;
    }

    setBusy(true);
    try {
      const res = await webApi.verifyEmailOtp({
        email: email.trim(),
        otp: otpCode.trim(),
        purpose: 'email_verification',
      });
      if (res.data.user && res.data.tokens) {
        finishAuth(res.data.user, res.data.tokens);
      } else {
        setInfo('Email terverifikasi! Silakan masuk dengan email dan kata sandi Anda.');
        switchMode('login');
      }
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Kode OTP tidak valid.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.trim().length !== 6) {
      setError('Masukkan 6 digit kode OTP dari email Anda.');
      return;
    }
    setBusy(true);
    try {
      await webApi.verifyEmailOtp({
        email: email.trim(),
        otp: otpCode.trim(),
        purpose: 'password_reset',
        newPassword,
      });
      setNewPassword('');
      setOtpCode('');
      setOtpSent(false);
      setMode('login');
      setInfo('Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.');
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-container" style={{ paddingTop: 26, paddingBottom: 56 }}>
      <div className="login-shell animate-fade-up">
        {/* Left Visual Brand Panel */}
        <section className="hero login-hero" style={{ marginTop: 0, height: '100%' }}>
          <GeometricOrnament size={300} className="hero-ornament spin-slow" />
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: 28 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
                <SirajStarLogo size={52} />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>SIRAJ</div>
                  <div style={{ fontSize: 11.5, color: '#f8e4a3', fontWeight: 700, letterSpacing: '0.08em' }}>
                    SMART ISLAMIC DIGITAL ECOSYSTEM
                  </div>
                </div>
              </div>

              <h1 style={{ fontSize: 32, margin: '0 0 12px' }}>
                Masuk dengan Aman &amp; Nyaman
              </h1>
              <p style={{ fontSize: 14.5 }}>
                Sinkronisasi target ibadah harian, riwayat zakat &amp; faraidh, jurnal muhasabah
                terenkripsi, sedekah QRIS, hingga asisten <strong>SIRAJ AI</strong> dalam satu akun.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                { icon: ShieldCheck, text: 'Enkripsi kata sandi Argon2id & rotasi token otomatis' },
                { icon: Sparkles, text: 'Verifikasi 2 langkah (MFA) hanya muncul jika akun mengaktifkannya' },
                { icon: Mail, text: 'Pendaftaran & pemulihan akun aman dengan kode OTP 6 digit' },
              ].map(({ icon: Icon, text }) => (
                <div
                  key={text}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.10)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    fontSize: 13,
                    color: 'rgba(255,255,255,0.92)',
                  }}
                >
                  <Icon size={16} color="#f2d06b" style={{ flexShrink: 0 }} />
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Liquid Glass Auth Card */}
        <section className="card" style={{ padding: 30, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 20, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 999 }}
              onClick={() => switchMode('login')}
            >
              <KeyRound size={13} /> Masuk
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'otp' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 999 }}
              onClick={() => switchMode('otp')}
            >
              <Mail size={13} /> OTP Email
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 999 }}
              onClick={() => switchMode('register')}
            >
              <UserPlus size={13} /> Daftar
            </button>
          </div>

          <h2 style={{ margin: '0 0 6px', fontSize: 24, letterSpacing: '-0.02em' }}>
            {mode === 'login' && 'Selamat Datang Kembali'}
            {mode === 'otp' && 'Masuk dengan Kode OTP'}
            {mode === 'register' && 'Buat Akun SIRAJ Baru'}
            {mode === 'reset' && 'Reset Kata Sandi'}
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {mode === 'login' && 'Masukkan email dan kata sandi akun SIRAJ Anda.'}
            {mode === 'otp' && 'Kami akan mengirimkan kode 6 digit ke email Anda.'}
            {mode === 'register' && (otpSent ? 'Masukkan 6 digit kode OTP untuk mengaktifkan akun baru Anda.' : 'Lengkapi data diri Anda untuk mulai menggunakan SIRAJ.')}
            {mode === 'reset' && 'Masukkan email terdaftar untuk menerima kode pemulihan.'}
          </p>

          {error ? (
            <div className="badge badge-danger" style={{ width: '100%', padding: '11px 14px', borderRadius: 12, fontSize: 12.5, marginBottom: 14 }}>
              {error}
            </div>
          ) : null}

          {info ? (
            <div className="badge badge-emerald" style={{ width: '100%', padding: '11px 14px', borderRadius: 12, fontSize: 12.5, marginBottom: 14 }}>
              {info}
            </div>
          ) : null}

          {mode === 'login' ? (
            <form onSubmit={(e) => void handlePasswordLogin(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Email
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (mfaRequired) {
                      setMfaRequired(false);
                      setMfaCode('');
                    }
                  }}
                  placeholder="nama@email.com"
                />
              </label>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Kata Sandi</label>
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    style={{ border: 'none', background: 'transparent', color: 'var(--primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    style={{ paddingRight: 44 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Tampilkan kata sandi"
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                    }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Dynamic MFA field — ONLY appears when backend confirms this account has MFA enabled */}
              {mfaRequired ? (
                <div className="card animate-fade-up" style={{ padding: 14, background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}>
                  <label style={{ fontSize: 12.5, fontWeight: 800, display: 'block', marginBottom: 6 }}>
                    Kode Verifikasi MFA (6 Digit)
                  </label>
                  <input
                    ref={mfaInputRef}
                    className="input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="000000"
                    style={{ textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800 }}
                  />
                </div>
              ) : null}

              <button type="submit" className="btn btn-primary" disabled={busy} style={{ marginTop: 4, padding: 13 }}>
                <span>{busy ? 'Memverifikasi...' : mfaRequired ? 'Verifikasi & Masuk' : 'Masuk Sekarang'}</span>
                <ArrowRight size={16} />
              </button>
            </form>
          ) : null}

          {mode === 'otp' ? (
            <form onSubmit={(e) => void handleOtpLogin(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Email
                <input className="input" style={{ marginTop: 5 }} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
              </label>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy || cooldown > 0}
                onClick={() => void handleSendOtp('login_otp')}
              >
                <Mail size={14} />
                {cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : otpSent ? 'Kirim Ulang Kode OTP' : 'Kirim Kode OTP 6 Digit'}
              </button>
              {otpSent ? (
                <>
                  <input
                    className="input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="000000"
                    style={{ textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800 }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={busy} style={{ padding: 13 }}>
                    {busy ? 'Memverifikasi...' : 'Verifikasi OTP & Masuk'}
                  </button>
                </>
              ) : null}
            </form>
          ) : null}

          {mode === 'register' ? (
            <form onSubmit={(e) => void handleRegister(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Nama Lengkap
                <input className="input" style={{ marginTop: 5 }} required minLength={2} disabled={otpSent} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama lengkap Anda" />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Email
                <input className="input" style={{ marginTop: 5 }} type="email" required disabled={otpSent} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
              </label>
              {!otpSent ? (
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                    Kata Sandi (min. 8 karakter: huruf besar, kecil &amp; angka)
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      className="input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Contoh: SirajAman123"
                      style={{ paddingRight: 44 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {[
                      ['Min. 8 karakter', password.length >= 8],
                      ['Huruf besar', /[A-Z]/.test(password)],
                      ['Huruf kecil', /[a-z]/.test(password)],
                      ['Angka', /\d/.test(password)],
                    ].map(([label, ok]) => (
                      <span
                        key={String(label)}
                        className={`badge ${ok ? 'badge-emerald' : 'badge-warning'}`}
                        style={{ fontSize: 10.5 }}
                      >
                        {ok ? '✓' : '•'} {String(label)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <input
                    className="input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Masukkan 6 digit OTP"
                    style={{ textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800 }}
                  />
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy || cooldown > 0} onClick={() => void handleSendOtp('email_verification')}>
                    {cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : 'Kirim Ulang Kode OTP'}
                  </button>
                </>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy} style={{ padding: 13 }}>
                {busy ? 'Memproses...' : otpSent ? 'Verifikasi & Aktifkan Akun' : 'Kirim Kode OTP Pendaftaran'}
              </button>
            </form>
          ) : null}

          {mode === 'reset' ? (
            <form onSubmit={(e) => void handleResetPassword(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Email Terdaftar
                <input className="input" style={{ marginTop: 5 }} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
              </label>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy || cooldown > 0} onClick={() => void handleSendOtp('password_reset')}>
                {cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : 'Kirim Kode OTP Pemulihan'}
              </button>
              {otpSent ? (
                <>
                  <input className="input" type="text" inputMode="numeric" maxLength={6} required value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ''))} placeholder="000000" style={{ textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800 }} />
                  <input className="input" type={showPassword ? 'text' : 'password'} required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Kata sandi baru (Huruf besar, kecil & angka)" />
                  <button type="submit" className="btn btn-primary" disabled={busy} style={{ padding: 13 }}>
                    {busy ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                  </button>
                </>
              ) : null}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => switchMode('login')}>
                ← Kembali ke Masuk
              </button>
            </form>
          ) : null}

          <div style={{ marginTop: 22, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
            <Link to="/" style={{ color: 'var(--primary)', fontWeight: 700 }}>
              ← Kembali ke Beranda SIRAJ
            </Link>
          </div>
        </section>
      </div>

      <style>{`
        .login-shell {
          display: grid;
          grid-template-columns: 1.05fr 0.95fr;
          gap: 22px;
          align-items: stretch;
          max-width: 1040px;
          margin: 0 auto;
        }
        @media (max-width: 860px) {
          .login-shell { grid-template-columns: 1fr; }
          .login-hero { display: none; }
        }
      `}</style>
    </div>
  );
};
