import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Heart,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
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
import { SirajSession, webApi, WebApiError } from '../services/api';

type AdminTab = 'overview' | 'events' | 'approvals' | 'audit' | 'ecosystem';

interface Props {
  session: SirajSession | null;
  onSessionChange: (next: SirajSession | null) => void;
}

const SEV_COLORS: Record<string, string> = {
  critical: '#DC2626',
  high: '#EA580C',
  medium: '#D97706',
  low: '#0284C7',
  informational: '#059669',
};

export const AdminDashboardPage: React.FC<Props> = ({ session, onSessionChange }) => {
  const isAdminRole = session?.user.role === 'admin' || session?.user.role === 'security_auditor';

  // Login form state (MFA stays hidden unless the account actually has MFA enabled)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState('');

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [dash, setDash] = useState<Awaited<ReturnType<typeof webApi.getAdminDashboard>>['data'] | null>(null);
  const [approvals, setApprovals] = useState<Awaited<ReturnType<typeof webApi.getApprovals>>['data']>([]);
  const [auditLogs, setAuditLogs] = useState<Awaited<ReturnType<typeof webApi.getAuditLogs>>['data'] | null>(null);
  const [auditVerify, setAuditVerify] = useState<{ valid: boolean; checkedCount: number; reason?: string } | null>(null);
  const [playbook, setPlaybook] = useState<Awaited<ReturnType<typeof webApi.getIncidentPlaybook>>['data'] | null>(null);
  const [campaigns, setCampaigns] = useState<Awaited<ReturnType<typeof webApi.getCampaigns>>['data']>([]);
  const [wakaf, setWakaf] = useState<Awaited<ReturnType<typeof webApi.getWakafProjects>>['data']>([]);

  const loadAll = useCallback(async () => {
    if (!isAdminRole) return;
    setLoading(true);
    try {
      const [dRes, aRes, lRes, pRes, cRes, wRes] = await Promise.all([
        webApi.getAdminDashboard(),
        webApi.getApprovals('pending'),
        webApi.getAuditLogs(1, 20),
        webApi.getIncidentPlaybook(),
        webApi.getCampaigns(),
        webApi.getWakafProjects(),
      ]);
      setDash(dRes.data);
      setApprovals(aRes.data);
      setAuditLogs(lRes.data);
      setPlaybook(pRes.data);
      setCampaigns(cRes.data);
      setWakaf(wRes.data);
      setBannerMsg(null);
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text:
          err instanceof WebApiError
            ? err.message
            : 'Gagal memuat data Admin Dashboard. Pastikan sesi admin & MFA valid.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdminRole]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    if (mfaRequired && mfaCode.trim().length !== 6) {
      setLoginErr('Masukkan 6 digit kode MFA dari aplikasi Authenticator Anda.');
      return;
    }
    setLoginBusy(true);
    try {
      const res = await webApi.login(
        email.trim(),
        password,
        mfaRequired && mfaCode.trim() ? mfaCode.trim() : undefined,
      );
      const next: SirajSession = {
        accessToken: res.data.tokens.accessToken,
        refreshToken: res.data.tokens.refreshToken,
        user: res.data.user,
      };
      onSessionChange(next);
      setPassword('');
      setMfaCode('');
      setMfaRequired(false);
    } catch (err) {
      if (err instanceof WebApiError && err.message.toLowerCase().includes('mfa')) {
        setMfaRequired(true);
        setLoginErr(err.message);
      } else {
        setLoginErr(err instanceof WebApiError ? err.message : 'Login admin gagal.');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRunIntegrity = async () => {
    setBannerMsg(null);
    try {
      const res = await webApi.runIntegrityCheck();
      setBannerMsg({
        type: res.data.overallStatus === 'healthy' ? 'ok' : 'err',
        text: `Cek integritas selesai: status ${res.data.overallStatus.toUpperCase()} (Audit: ${res.data.auditChainCheck.valid ? 'OK' : 'GAGAL'}, Ledger: ${res.data.ledgerReconciliation.consistent ? 'OK' : 'SELISIH'}, Donasi: ${res.data.paymentReconciliation.consistent ? 'OK' : 'SELISIH'}).`,
      });
      await loadAll();
    } catch (err) {
      setBannerMsg({ type: 'err', text: err instanceof WebApiError ? err.message : 'Gagal menjalankan cek integritas.' });
    }
  };

  const handleVerifyAudit = async () => {
    try {
      const res = await webApi.verifyAuditChain();
      setAuditVerify(res.data);
      setBannerMsg({
        type: res.data.valid ? 'ok' : 'err',
        text: res.data.valid
          ? `Rantai hash HMAC-SHA256 VALID (${res.data.checkedCount} entri terverifikasi).`
          : `Peringatan! Integritas audit terputus: ${res.data.reason || 'HMAC mismatch'}`,
      });
    } catch (err) {
      setBannerMsg({ type: 'err', text: err instanceof WebApiError ? err.message : 'Gagal memverifikasi audit log.' });
    }
  };

  const handleTriage = async (id: string, status: 'investigating' | 'resolved') => {
    try {
      await webApi.triageEvent(id, status, `Ditindaklanjuti via Admin Web Dashboard (${status}).`);
      setBannerMsg({ type: 'ok', text: `Status alert diperbarui ke ${status.toUpperCase()}.` });
      await loadAll();
    } catch (err) {
      setBannerMsg({ type: 'err', text: err instanceof WebApiError ? err.message : 'Gagal memperbarui alert.' });
    }
  };

  const handleApproval = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await webApi.decideApproval(
        id,
        decision,
        decision === 'approved' ? 'Disetujui melalui SIRAJ Admin Dashboard.' : 'Ditolak melalui SIRAJ Admin Dashboard.',
      );
      setBannerMsg({ type: 'ok', text: `Usulan berhasil di-${decision === 'approved' ? 'setujui' : 'tolak'}.` });
      await loadAll();
    } catch (err) {
      setBannerMsg({ type: 'err', text: err instanceof WebApiError ? err.message : 'Gagal memproses keputusan dual approval.' });
    }
  };

  // Unauthenticated / Non-Admin Gate
  if (!session || !isAdminRole) {
    return (
      <div className="app-container" style={{ marginTop: 40, paddingBottom: 60, maxWidth: 480 }}>
        <div className="card animate-fade-up" style={{ padding: 30 }}>
          <div className="badge badge-gold" style={{ marginBottom: 12 }}>
            <Lock size={12} /> Area Terbatas · RBAC + MFA
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: 24 }}>SIRAJ Admin Command Center</h1>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Dashboard ini menampilkan indikator keamanan PRD v1.1, integritas audit HMAC-SHA256, dual approval maker-checker, dan pemantauan ekosistem.
          </p>

          {session && !isAdminRole ? (
            <div className="badge badge-warning" style={{ borderRadius: 12, padding: 12, width: '100%', marginBottom: 16 }}>
              Anda saat ini masuk sebagai <strong>{session.user.email}</strong> (role: <code>{session.user.role}</code>). Masuk menggunakan akun <code>admin</code> atau <code>security_auditor</code>.
            </div>
          ) : null}

          <form onSubmit={(e) => void handleAdminLogin(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Email Admin / Auditor
              <input className="input" style={{ marginTop: 4 }} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@siraj.id" />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 700 }}>
              Kata Sandi
              <input className="input" style={{ marginTop: 4 }} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </label>
            {mfaRequired ? (
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                Kode Verifikasi MFA (6 Digit)
                <input
                  className="input"
                  style={{ marginTop: 4, textAlign: 'center', letterSpacing: 10, fontSize: 18, fontWeight: 800 }}
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="000000"
                />
              </label>
            ) : null}
            {loginErr ? (
              <div className="badge badge-danger" style={{ borderRadius: 10, padding: 10 }}>
                {loginErr}
              </div>
            ) : null}
            <button type="submit" className="btn btn-primary" disabled={loginBusy}>
              <ShieldCheck size={16} />
              {loginBusy ? 'Memverifikasi...' : 'Masuk ke Admin Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const indicatorChartData = dash
    ? [
        { name: 'Gagal Login', value: dash.indicators.failedLogins24h },
        { name: 'Login Anomali', value: dash.indicators.unusualLogins24h },
        { name: 'Akses Ditolak', value: dash.indicators.unauthorizedAttempts24h },
        { name: 'Perubahan', value: dash.indicators.sensitiveChanges24h },
        { name: 'Bot/Anomali', value: dash.indicators.botAnomalies24h },
        { name: 'Manipulasi', value: dash.indicators.manipulationAttempts24h },
      ]
    : [];

  const severityPieData = dash
    ? Object.entries(dash.openAlertsBySeverity)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => ({ name: k, value: v, color: SEV_COLORS[k] || '#047857' }))
    : [];

  return (
    <div className="app-container">
      <div className="admin-shell">
        <aside className="admin-sidebar">
          <div style={{ padding: '6px 8px 14px', borderBottom: '1px solid var(--border)', marginBottom: 10 }}>
            <div className="badge badge-gold" style={{ marginBottom: 6 }}>
              <ShieldCheck size={12} /> {session.user.role.toUpperCase()}
            </div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>{session.user.name}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{session.user.email}</div>
          </div>

          {[
            { id: 'overview', label: 'Ringkasan Keamanan', icon: Activity },
            { id: 'events', label: 'Alert Keamanan', icon: ShieldAlert, count: dash?.openSecurityEvents.length },
            { id: 'approvals', label: 'Dual Approval', icon: FileCheck2, count: approvals.length },
            { id: 'audit', label: 'Audit Log HMAC', icon: Lock },
            { id: 'ecosystem', label: 'Kampanye & Playbook', icon: Heart },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`admin-nav-btn${tab === item.id ? ' active' : ''}`}
                onClick={() => setTab(item.id as AdminTab)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  <Icon size={16} />
                  {item.label}
                </span>
                {item.count !== undefined && item.count > 0 ? (
                  <span className="badge badge-danger" style={{ padding: '2px 7px' }}>{item.count}</span>
                ) : null}
              </button>
            );
          })}

          <button type="button" className="btn btn-outline btn-sm" style={{ width: '100%', marginTop: 14 }} onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw size={13} /> Refresh Data
          </button>
        </aside>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card" style={{ background: 'var(--hero-gradient)', color: '#fff', border: 'none', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <span className="hero-chip">PRD v1.1 Command Center</span>
              <h1 style={{ margin: '10px 0 4px', fontSize: 25 }}>Dashboard Admin &amp; Integritas SIRAJ</h1>
              <p style={{ margin: 0, fontSize: 13.5, opacity: 0.86 }}>
                Pemantauan real-time keamanan, rekonsiliasi saldo ledger &amp; donasi, serta kendali operasional.
              </p>
            </div>
            <button type="button" className="btn btn-gold" onClick={() => void handleRunIntegrity()}>
              <ShieldCheck size={16} /> Jalankan Cek Integritas
            </button>
          </div>

          {bannerMsg ? (
            <div
              className="card"
              style={{
                padding: '12px 16px',
                background: bannerMsg.type === 'ok' ? 'var(--primary-soft)' : 'var(--danger-soft)',
                color: bannerMsg.type === 'ok' ? 'var(--primary)' : 'var(--danger)',
                fontWeight: 700,
                fontSize: 13.5,
              }}
            >
              {bannerMsg.text}
            </div>
          ) : null}

          {tab === 'overview' && dash ? (
            <>
              <div className="grid-4">
                {[
                  { label: 'Gagal Login (24j)', value: dash.indicators.failedLogins24h, cls: 'badge-warning' },
                  { label: 'Anomali & Manipulasi', value: dash.indicators.manipulationAttempts24h + dash.indicators.botAnomalies24h, cls: 'badge-danger' },
                  { label: 'Perubahan Audit (24j)', value: dash.indicators.sensitiveChanges24h, cls: 'badge-emerald' },
                  { label: 'Menunggu Approval', value: dash.indicators.pendingApprovalsCount, cls: 'badge-gold' },
                ].map((kpi) => (
                  <div key={kpi.label} className="card">
                    <span className={`badge ${kpi.cls}`}>{kpi.label}</span>
                    <div style={{ fontSize: 32, fontWeight: 800, marginTop: 10 }}>{kpi.value}</div>
                  </div>
                ))}
              </div>

              {/* Integrity Health */}
              <div className="grid-3">
                {[
                  { label: 'Audit Chain HMAC', ok: dash.latestIntegrityCheck?.auditChainValid ?? true },
                  { label: 'Rekonsiliasi Ledger', ok: dash.latestIntegrityCheck?.ledgerConsistent ?? true },
                  { label: 'Rekonsiliasi Donasi', ok: dash.latestIntegrityCheck?.paymentConsistent ?? true },
                ].map((item) => (
                  <div key={item.label} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {item.ok ? <CheckCircle2 size={28} color="var(--primary)" /> : <AlertTriangle size={28} color="var(--danger)" />}
                    <div>
                      <div style={{ fontWeight: 800 }}>{item.label}</div>
                      <div style={{ fontSize: 12.5, color: item.ok ? 'var(--primary)' : 'var(--danger)', fontWeight: 700 }}>
                        {dash.latestIntegrityCheck ? (item.ok ? 'Sehat & Konsisten' : 'Perlu Investigasi') : 'Belum pernah dicek'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Charts */}
              <div className="grid-2">
                <div className="card">
                  <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Indikator Keamanan (24 Jam)</h3>
                  <div style={{ height: 240 }}>
                    <ResponsiveContainer>
                      <BarChart data={indicatorChartData}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#047857" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="card">
                  <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Distribusi Alert Terbuka</h3>
                  {severityPieData.length > 0 ? (
                    <div style={{ height: 240 }}>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie data={severityPieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={86}>
                            {severityPieData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8, color: 'var(--primary)' }}>
                      <CheckCircle2 size={40} />
                      <strong>Tidak ada alert terbuka saat ini!</strong>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}

          {tab === 'events' ? (
            <div className="card">
              <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Alert &amp; Event Keamanan Terbuka</h2>
              <div className="table-wrap">
                <table className="siraj-table">
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Event Type</th>
                      <th>Ringkasan</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dash?.openSecurityEvents ?? []).map((ev) => (
                      <tr key={ev.id}>
                        <td><span className="badge badge-danger">{ev.severity.toUpperCase()}</span></td>
                        <td><code>{ev.eventType}</code></td>
                        <td>{ev.summary}</td>
                        <td>{ev.status}</td>
                        <td style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleTriage(ev.id, 'investigating')}>Investigasi</button>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleTriage(ev.id, 'resolved')}>Selesai</button>
                        </td>
                      </tr>
                    ))}
                    {!dash?.openSecurityEvents.length ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>Semua alert keamanan sudah ditangani.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'approvals' ? (
            <div className="card">
              <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Antrean Dual Approval (Maker-Checker)</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {approvals.map((ap) => (
                  <div key={ap.id} className="card" style={{ background: 'var(--bg-soft)', padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <span className="badge badge-gold">{ap.actionType}</span>
                        <div style={{ fontWeight: 800, marginTop: 6 }}>{ap.targetResource}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{ap.reason}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>Diajukan oleh: {ap.proposedByEmail}</div>
                      </div>
                      {session.user.role === 'admin' ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleApproval(ap.id, 'rejected')}>
                            <XCircle size={14} /> Tolak
                          </button>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleApproval(ap.id, 'approved')}>
                            <CheckCircle2 size={14} /> Setujui
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
                {!approvals.length ? (
                  <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>Tidak ada usulan dual approval yang menunggu.</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === 'audit' ? (
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Immutable Audit Logs (HMAC-SHA256)</h2>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleVerifyAudit()}>
                  <ShieldCheck size={14} /> Verifikasi Rantai Hash
                </button>
              </div>
              {auditVerify ? (
                <div className={`badge ${auditVerify.valid ? 'badge-emerald' : 'badge-danger'}`} style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 10 }}>
                  {auditVerify.valid
                    ? `Rantai Valid (${auditVerify.checkedCount} entri)`
                    : `Rantai Bermasalah: ${auditVerify.reason}`}
                </div>
              ) : null}
              <div className="table-wrap">
                <table className="siraj-table">
                  <thead>
                    <tr>
                      <th>Seq</th>
                      <th>Aksi</th>
                      <th>Modul</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Hash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(auditLogs?.items ?? []).map((l) => (
                      <tr key={l.activityId}>
                        <td>#{l.sequence}</td>
                        <td><strong>{l.action}</strong></td>
                        <td>{l.module}</td>
                        <td>{l.actorRole}</td>
                        <td><span className={`badge ${l.status === 'success' ? 'badge-emerald' : 'badge-danger'}`}>{l.status}</span></td>
                        <td><code>{l.entryHash.slice(0, 12)}…</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'ecosystem' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="card">
                <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Monitoring Kampanye Sedekah &amp; Wakaf</h2>
                <div className="grid-2">
                  {campaigns.map((c) => (
                    <div key={c.slug} className="card" style={{ background: 'var(--bg-soft)', padding: 14 }}>
                      <div style={{ fontWeight: 800 }}>{c.title}</div>
                      <div className="progress-track" style={{ margin: '8px 0' }}>
                        <div className="progress-fill" style={{ width: `${c.progressPercent}%` }} />
                      </div>
                      <div style={{ fontSize: 12.5 }}>
                        Rp {c.collectedAmountIdr.toLocaleString('id-ID')} / Rp {c.targetAmountIdr.toLocaleString('id-ID')} ({c.progressPercent}%)
                      </div>
                    </div>
                  ))}
                  {wakaf.map((w) => (
                    <div key={w.slug} className="card" style={{ background: 'var(--bg-soft)', padding: 14 }}>
                      <span className="badge badge-gold">Wakaf</span>
                      <div style={{ fontWeight: 800, marginTop: 4 }}>{w.title}</div>
                      <div className="progress-track" style={{ margin: '8px 0' }}>
                        <div className="progress-fill" style={{ width: `${w.progressPercent}%` }} />
                      </div>
                      <div style={{ fontSize: 12.5 }}>
                        Rp {w.collectedAmountIdr.toLocaleString('id-ID')} ({w.progressPercent}%)
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {playbook ? (
                <div className="card">
                  <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>Incident Response Playbook &amp; Backup Posture</h2>
                  <div className="badge badge-emerald" style={{ marginBottom: 10 }}>
                    RPO ≤ {playbook.rpoTargetMinutes} menit · RTO ≤ {playbook.rtoTargetHours} jam
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
                    {playbook.evidencePreservationRule}
                  </p>
                  <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
                    {playbook.steps.map((s) => (
                      <li key={s}>{s.replace(/^\d+\.\s*/, '')}</li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};
