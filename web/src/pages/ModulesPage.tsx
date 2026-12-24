import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Calculator,
  Calendar,
  Clock,
  Grid2X2,
  Heart,
  Leaf,
  MapPin,
  MessageSquareHeart,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { ECOSYSTEM_MODULES, WebModuleItem } from '../data/sirajData';
import { MODULE_GUIDES } from '../data/moduleGuides';
import { SirajSession } from '../services/api';

const CATEGORIES = [
  'Semua',
  'Ibadah & Ilmu',
  'Ekonomi & Filantropi',
  'AI & Etika Digital',
  'Komunitas & Sosial',
] as const;

const MODULE_ICONS: Record<string, { icon: React.ComponentType<{ size?: number }>; cls: string }> = {
  'smart-quran': { icon: BookOpen, cls: 'badge-emerald' },
  'siraj-ai': { icon: Sparkles, cls: 'badge-gold' },
  'smart-ibadah': { icon: Clock, cls: 'badge-emerald' },
  'smart-zakat': { icon: Calculator, cls: 'badge-info' },
  'smart-faraidh': { icon: Scale, cls: 'badge-info' },
  'smart-accounting': { icon: Wallet, cls: 'badge-emerald' },
  'smart-sedekah': { icon: Heart, cls: 'badge-danger' },
  'smart-tabayyun': { icon: ShieldAlert, cls: 'badge-warning' },
  'smart-digital-akhlak': { icon: MessageSquareHeart, cls: 'badge-gold' },
  'smart-muhasabah': { icon: Sparkles, cls: 'badge-emerald' },
  'smart-moderation': { icon: ShieldCheck, cls: 'badge-info' },
  'green-islam': { icon: Leaf, cls: 'badge-emerald' },
  'smart-halal': { icon: ShieldCheck, cls: 'badge-gold' },
  'smart-wakaf': { icon: Heart, cls: 'badge-gold' },
  'smart-hadith': { icon: BookMarked, cls: 'badge-emerald' },
  'smart-masjid': { icon: MapPin, cls: 'badge-info' },
  'smart-kalender': { icon: Calendar, cls: 'badge-gold' },
  'smart-muslim-finance': { icon: Wallet, cls: 'badge-info' },
  'smart-volunteer': { icon: Users, cls: 'badge-danger' },
  'smart-family': { icon: Users, cls: 'badge-emerald' },
};

function getModuleRoute(m: WebModuleItem): string {
  if (m.href) return m.href;
  if (m.toolKey === 'tabayyun') return '/ai?mode=tabayyun';
  if (m.toolKey === 'akhlak') return '/ai?mode=akhlak';
  if (m.toolKey) return `/modules/${m.toolKey}`;
  return '/modules';
}

interface Props {
  session: SirajSession | null;
  onRequireLogin: () => void;
}

export const ModulesPage: React.FC<Props> = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [category, setCategory] = useState<string>('Semua');
  const [search, setSearch] = useState('');

  // Redirect legacy ?tool=<key> links cleanly to each module's dedicated full page
  useEffect(() => {
    const tool = searchParams.get('tool');
    if (!tool) return;
    if (tool === 'sedekah') navigate('/sedekah', { replace: true });
    else if (tool === 'wakaf') navigate('/wakaf', { replace: true });
    else if (tool === 'tabayyun') navigate('/ai?mode=tabayyun', { replace: true });
    else if (tool === 'akhlak') navigate('/ai?mode=akhlak', { replace: true });
    else navigate(`/modules/${encodeURIComponent(tool)}`, { replace: true });
  }, [searchParams, navigate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ECOSYSTEM_MODULES.filter((m) => {
      if (category !== 'Semua' && m.category !== category) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q);
    });
  }, [category, search]);

  return (
    <div className="app-container" style={{ marginTop: 22, paddingBottom: 56 }}>
      <section className="hero animate-fade-up" style={{ marginTop: 0, padding: '32px 34px', marginBottom: 22 }}>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 740 }}>
          <div className="hero-chip">
            <Grid2X2 size={13} /> 20 Modul · Halaman Khusus Lengkap
          </div>
          <h1 style={{ fontSize: 'clamp(26px, 3.4vw, 38px)', marginTop: 12 }}>
            Jelajahi Seluruh Ekosistem SIRAJ
          </h1>
          <p>
            Setiap modul kini memiliki <strong>halaman khusus interaktif</strong> sendiri lengkap dengan panduan
            langkah demi langkah, grafik, filter pintar, dan riwayat nyata langsung dari MongoDB.
          </p>
        </div>
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
          <input
            className="input"
            style={{ paddingLeft: 38 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari modul (zakat, faraidh, sedekah, halal, wakaf, masjid, dll)..."
          />
        </div>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn btn-sm ${category === c ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid-3">
        {filtered.map((m) => {
          const iconMeta = MODULE_ICONS[m.slug] || { icon: Grid2X2, cls: 'badge-emerald' };
          const ModIcon = iconMeta.icon;
          const guide = m.toolKey ? MODULE_GUIDES[m.toolKey] : undefined;
          const route = getModuleRoute(m);

          return (
            <article
              key={m.slug}
              className="card card-interactive"
              onClick={() => navigate(route)}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className={`badge ${iconMeta.cls}`} style={{ padding: 10, borderRadius: 14 }}>
                  <ModIcon size={18} />
                </span>
                <span className={`badge ${m.tier === 'core' ? 'badge-emerald' : 'badge-gold'}`}>
                  {m.category}
                </span>
              </div>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{m.name}</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, flex: 1 }}>
                {m.description}
              </p>
              {guide ? (
                <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg-soft)', fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  <strong style={{ color: 'var(--primary)' }}>Fitur:</strong> {guide.tagline}
                </div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 2 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                  Halaman Khusus Interaktif
                </span>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Buka Halaman <ArrowRight size={13} />
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
