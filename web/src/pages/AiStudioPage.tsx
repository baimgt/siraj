import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Copy,
  Heart,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { AI_QUICK_PROMPTS, AiMode, runWebLocalAi } from '../data/sirajData';
import { webApi } from '../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engine?: string;
  arabicSnippet?: string;
  citations?: string[];
  followUps?: string[];
  disclaimer?: string;
  time: string;
}

const MODES: Array<{ id: AiMode; label: string; desc: string; icon: typeof Sparkles }> = [
  { id: 'islamic_qa', label: 'Tanya Islami', desc: 'Fikih, doa, zakat & profil SIRAJ', icon: Sparkles },
  { id: 'quran', label: 'Al-Qur’an', desc: 'Ringkasan & tadabbur 114 Surah', icon: BookOpen },
  { id: 'tabayyun', label: 'Cek Tabayyun', desc: 'Deteksi hoaks & clickbait', icon: ShieldCheck },
  { id: 'akhlak', label: 'Cek Akhlak', desc: 'Uji kesopanan kalimat', icon: MessageSquareText },
];

function renderRich(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={idx} style={{ color: 'var(--primary)' }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

function makeWelcome(): Message {
  return {
    id: 'welcome',
    role: 'assistant',
    engine: 'SIRAJ AI · Asisten Islami Interaktif',
    text: 'Assalamu’alaikum! Saya **SIRAJ AI**, asisten cerdas dalam ekosistem SIRAJ yang dibuat & dikembangkan oleh **Ibrahim Abdullah**.\n\nTanyakan apa saja seputar Al-Qur’an 114 Surah, ibadah harian, doa, zakat, faraidh, cek hoaks (Tabayyun), atau perhalus kalimat santun. ✨',
    citations: ['Ibrahim Abdullah — Creator of SIRAJ', 'Anti-Prompt Injection'],
    followUps: [
      'Siapa pembuat SIRAJ?',
      'Jelaskan hikmah Surah Al-Kahf',
      'Hitung zakat penghasilan 8 juta/bulan',
    ],
    disclaimer: 'Alat bantu edukasi Islami — bukan penetapan fatwa final.',
    time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
  };
}

export const AiStudioPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<AiMode>(() => {
    const m = searchParams.get('mode');
    return m === 'quran' || m === 'tabayyun' || m === 'akhlak' ? m : 'islamic_qa';
  });
  const [messages, setMessages] = useState<Message[]>([makeWelcome()]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const initialHandled = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const send = async (customText?: string, overrideMode?: AiMode) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;
    const activeMode = overrideMode ?? mode;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    const historySnapshot = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setInput('');
    setSending(true);

    try {
      let data: {
        engine: string;
        reply: string;
        arabicSnippet?: string;
        citations: string[];
        followUps?: string[];
        disclaimer: string;
      };
      try {
        const res = await webApi.chatAi({ message: text, mode: activeMode, history: historySnapshot });
        data = res.data;
      } catch {
        data = runWebLocalAi(text, activeMode);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          engine: data.engine,
          arabicSnippet: data.arabicSnippet,
          citations: data.citations,
          followUps: data.followUps,
          disclaimer: data.disclaimer,
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get('q');
    if (q && !initialHandled.current) {
      initialHandled.current = true;
      const m = searchParams.get('mode');
      const targetMode: AiMode = m === 'quran' || m === 'tabayyun' || m === 'akhlak' ? m : 'islamic_qa';
      setMode(targetMode);
      setSearchParams({}, { replace: true });
      void send(q, targetMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = async (msg: Message) => {
    try {
      await navigator.clipboard.writeText(msg.text.replace(/\*\*/g, ''));
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="app-container" style={{ marginTop: 22, paddingBottom: 40 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '290px minmax(0, 1fr)', gap: 20 }} className="ai-layout">
        {/* Left Interactive Control Panel */}
        <aside className="card" style={{ height: 'fit-content', position: 'sticky', top: 90 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div className="badge badge-gold" style={{ padding: 10, borderRadius: 14 }}>
              <Sparkles size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>SIRAJ AI Studio</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Mode Cerdas Interaktif</div>
            </div>
          </div>

          <div
            style={{
              background: 'var(--primary-soft)',
              borderRadius: 14,
              padding: '10px 12px',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <UserCheck size={18} color="var(--primary)" />
            <div style={{ fontSize: 12 }}>
              <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Pembuat &amp; Pengembang</div>
              <div style={{ color: 'var(--primary)', fontWeight: 800 }}>Ibrahim Abdullah</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`admin-nav-btn${active ? ' active' : ''}`}
                  style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Icon size={15} />
                    <span>{m.label}</span>
                  </div>
                  <span style={{ fontSize: 11, opacity: active ? 0.85 : 0.7, fontWeight: 500, paddingLeft: 23 }}>
                    {m.desc}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: 8 }}>
              PERTANYAAN CEPAT
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {AI_QUICK_PROMPTS[mode].map((p) => (
                <button
                  key={p}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void send(p)}
                  style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 600 }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: '100%', marginTop: 14 }}
            onClick={() => setMessages([makeWelcome()])}
          >
            <RotateCcw size={13} /> Mulai Percakapan Baru
          </button>
        </aside>

        {/* Right Chat Window */}
        <section className="card" style={{ display: 'flex', flexDirection: 'column', minHeight: '72vh', padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              padding: '16px 22px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-soft)',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>
                {MODES.find((m) => m.id === mode)?.label}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {MODES.find((m) => m.id === mode)?.desc} · Anti-Prompt Injection aktif
              </div>
            </div>
            <span className="badge badge-emerald">Online Ready</span>
          </div>

          <div style={{ flex: 1, padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {messages.map((m, idx) => {
              const isUser = m.role === 'user';
              const isLast = idx === messages.length - 1;
              if (isUser) {
                return (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        maxWidth: '78%',
                        background: 'var(--hero-gradient)',
                        color: '#fff',
                        padding: '12px 16px',
                        borderRadius: '18px 18px 4px 18px',
                        fontSize: 14,
                        lineHeight: 1.6,
                      }}
                    >
                      {m.text}
                      <div style={{ fontSize: 10.5, opacity: 0.78, textAlign: 'right', marginTop: 4 }}>{m.time}</div>
                    </div>
                  </div>
                );
              }

              const liked = Boolean(likedIds[m.id]);
              return (
                <div key={m.id} className="animate-fade-up" style={{ maxWidth: '88%' }}>
                  <div
                    style={{
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      borderRadius: '18px 18px 18px 4px',
                      padding: 18,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: 'var(--primary)' }}>
                        <Sparkles size={14} /> {m.engine || 'SIRAJ AI'}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.time}</span>
                    </div>

                    {m.arabicSnippet ? (
                      <div
                        className="arabic"
                        style={{
                          fontSize: 24,
                          color: 'var(--primary)',
                          background: 'var(--primary-soft)',
                          padding: '10px 14px',
                          borderRadius: 12,
                          borderRight: '3px solid var(--accent)',
                          marginBottom: 10,
                        }}
                      >
                        {m.arabicSnippet}
                      </div>
                    ) : null}

                    <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                      {renderRich(m.text)}
                    </div>

                    {m.citations?.length ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                        {m.citations.map((c) => (
                          <span key={c} className="badge badge-gold">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        borderTop: '1px solid var(--border)',
                        marginTop: 12,
                        paddingTop: 10,
                      }}
                    >
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>ⓘ {m.disclaimer}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30, color: liked ? '#BE123C' : undefined }}
                          onClick={() => setLikedIds((p) => ({ ...p, [m.id]: !p[m.id] }))}
                          title="Suka"
                        >
                          <Heart size={13} fill={liked ? '#BE123C' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          onClick={() => void copyText(m)}
                          title="Salin jawaban"
                        >
                          {copiedId === m.id ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {isLast && !sending && m.followUps?.length ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 9 }}>
                      {m.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ borderRadius: 999, borderColor: 'var(--primary)', color: 'var(--primary)' }}
                          onClick={() => void send(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {sending ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'var(--bg)', borderRadius: 16, width: 'fit-content', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>SIRAJ AI sedang menyusun jawaban</span>
                <span className="typing-dots">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            style={{
              padding: 14,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              gap: 10,
              background: 'var(--surface)',
            }}
          >
            <input
              className="input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ketik pertanyaan Islam, doa, surah, cek hoaks, atau tanya pembuat SIRAJ..."
            />
            <button type="submit" className="btn btn-primary" disabled={!input.trim() || sending}>
              <Send size={16} />
              <span>Kirim</span>
            </button>
          </form>
        </section>
      </div>
      <style>{`
        @media (max-width: 900px) {
          .ai-layout { grid-template-columns: 1fr !important; }
          .ai-layout aside { position: static !important; }
        }
      `}</style>
    </div>
  );
};
