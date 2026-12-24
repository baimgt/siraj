import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, History, Info, ShieldCheck } from 'lucide-react';
import { GeometricOrnament } from './RubElHizb';
import { MODULE_GUIDES } from '../data/moduleGuides';
import { ECOSYSTEM_MODULES } from '../data/sirajData';

interface Props {
  toolKey: string;
  title: string;
  category: string;
  gradient: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  heroStat?: { label: string; value: string; sub: string; actionLabel?: string; actionTo?: string };
  showProfileShortcut?: boolean;
  children: React.ReactNode;
}

export const ModulePageShell: React.FC<Props> = ({
  toolKey,
  title,
  category,
  gradient,
  icon: Icon,
  heroStat,
  showProfileShortcut = true,
  children,
}) => {
  const guide = MODULE_GUIDES[toolKey];
  const related = ECOSYSTEM_MODULES.filter((m) => m.category === category && m.toolKey !== toolKey).slice(0, 3);

  return (
    <div className="app-container" style={{ marginTop: 18, paddingBottom: 64 }}>
      {/* Top navigation bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <Link to="/modules" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Semua 20 Modul
        </Link>
        {showProfileShortcut && guide?.profileSub ? (
          <Link to={`/profile?tab=transactions&sub=${guide.profileSub}`} className="btn btn-outline btn-sm">
            <History size={14} /> Riwayat Detail di Profil
          </Link>
        ) : null}
      </div>

      {/* Liquid Glass Module Hero */}
      <section className="hero animate-fade-up" style={{ marginTop: 0, padding: '32px 34px', background: gradient }}>
        <GeometricOrnament size={280} className="hero-ornament spin-slow" />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 24,
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ maxWidth: 660 }}>
            <div className="hero-chip" style={{ marginBottom: 12 }}>
              <Icon size={13} /> {category}
            </div>
            <h1 style={{ fontSize: 'clamp(26px, 3.4vw, 38px)', margin: '0 0 10px' }}>{title}</h1>
            <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.9)' }}>
              {guide ? `${guide.tagline} ${guide.purpose}` : ''}
            </p>
          </div>

          {heroStat ? (
            <div className="prayer-glass" style={{ minWidth: 240, maxWidth: 340, width: '100%', wordBreak: 'break-word' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#f2d06b', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                {heroStat.label}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{heroStat.value}</div>
              <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.82)', marginTop: 3 }}>{heroStat.sub}</div>
              {heroStat.actionLabel && heroStat.actionTo ? (
                <Link to={heroStat.actionTo} className="btn btn-gold btn-sm" style={{ marginTop: 12, width: '100%' }}>
                  {heroStat.actionLabel} <ArrowRight size={13} />
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {/* 3-Step Interactive Guide */}
      {guide ? (
        <section className="card" style={{ marginTop: 20, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14.5, color: 'var(--primary)' }}>
              <Info size={16} /> Panduan Singkat &amp; Cara Menggunakan
            </strong>
            <span className="badge badge-gold">
              <ShieldCheck size={12} /> {guide.note.length > 72 ? 'Transparan & Terverifikasi' : guide.note}
            </span>
          </div>
          <div className="grid-3" style={{ gap: 10 }}>
            {guide.steps.map((step, idx) => (
              <div key={idx} style={{ padding: 12, borderRadius: 14, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span className="badge badge-emerald" style={{ flexShrink: 0 }}>{idx + 1}</span>
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{step}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            <strong>Catatan penting:</strong> {guide.note}
          </div>
        </section>
      ) : null}

      {/* Main Workspace */}
      <div style={{ marginTop: 22 }}>{children}</div>

      {/* Related Modules Navigation */}
      {related.length > 0 ? (
        <section style={{ marginTop: 42 }}>
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="section-title" style={{ fontSize: 19 }}>Modul Terkait Lainnya</h2>
              <p className="section-sub">Lanjutkan eksplorasi fitur dalam kategori {category}.</p>
            </div>
          </div>
          <div className="grid-3" style={{ gap: 14 }}>
            {related.map((m) => {
              const target = m.href || (m.toolKey ? `/modules/${m.toolKey}` : '/modules');
              return (
                <Link key={m.slug} to={target} className="card card-interactive" style={{ padding: 16 }}>
                  <span className="badge badge-emerald" style={{ marginBottom: 8 }}>{m.category}</span>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{m.name}</div>
                  <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {m.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
};
