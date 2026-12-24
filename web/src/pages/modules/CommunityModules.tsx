import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Leaf,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ModulePageShell } from '../../components/ModulePageShell';
import { ModulePageProps } from './EconomyModules';
import { webApi, WebApiError } from '../../services/api';

/* =======================================
 * 11. SMART MODERATION (/modules/moderation)
 * ======================================= */
export const ModerationModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [quizzes, setQuizzes] = useState<Awaited<ReturnType<typeof webApi.getModerationQuizzes>>['data']['items']>([]);
  const [progress, setProgress] = useState<Awaited<ReturnType<typeof webApi.getModerationProgress>>['data'] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Awaited<ReturnType<typeof webApi.submitModerationQuiz>>['data'] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setQuizzes((await webApi.getModerationQuizzes()).data.items);
    if (session) setProgress((await webApi.getModerationProgress()).data);
  }, [session]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const activeQuiz = quizzes.find((q) => q.id === activeId);
  const answeredCount = activeQuiz ? activeQuiz.questions.filter((_, i) => answers[i] !== undefined).length : 0;

  const handleSubmit = async () => {
    if (!session) {
      onRequireLogin('/modules/moderation');
      return;
    }
    if (!activeQuiz) return;
    try {
      const res = await webApi.submitModerationQuiz(
        activeQuiz.id,
        activeQuiz.questions.map((_, i) => answers[i] ?? 0),
      );
      setResult(res.data);
      setMsg({ ok: true, text: `Skor ${res.data.scorePercent}% (+${res.data.pointsAwarded} poin)!` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal mengirim jawaban.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="moderation"
      title="Smart Moderation Academy"
      category="Komunitas & Sosial"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.95) 0%, rgba(2,132,199,0.88) 100%)"
      icon={ShieldCheck}
      heroStat={{
        label: 'Poin & Level Moderasi',
        value: progress ? `Lv. ${progress.level}` : 'Lv. 1',
        sub: progress ? `${progress.totalPoints} poin · ${progress.badges.length} badge diraih` : 'Belajar wasathiyah & toleransi',
      }}
    >
      {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%', marginBottom: 14 }}>{msg.text}</div> : null}

      {activeQuiz ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>{activeQuiz.title}</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                {answeredCount}/{activeQuiz.questions.length} terjawab · Badge: {activeQuiz.badgeTitle}
              </div>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { setActiveId(null); setResult(null); setAnswers({}); }}>
              Kembali ke Daftar
            </button>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.round((answeredCount / Math.max(1, activeQuiz.questions.length)) * 100)}%` }} />
          </div>

          {activeQuiz.questions.map((q) => (
            <div key={q.index} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>{q.index + 1}. {q.prompt}</div>
              {q.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`btn btn-sm ${answers[q.index] === idx ? 'btn-primary' : 'btn-outline'}`}
                  style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                  onClick={() => setAnswers((p) => ({ ...p, [q.index]: idx }))}
                >
                  {opt}
                </button>
              ))}
            </div>
          ))}

          <button type="button" className="btn btn-gold" onClick={() => void handleSubmit()} style={{ padding: 13 }}>
            {session ? 'Kirim Jawaban & Dapatkan Nilai' : 'Masuk untuk Mengirim Jawaban'}
          </button>

          {result ? (
            <div className="card" style={{ background: 'var(--primary-soft)' }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--primary)' }}>
                Skor: {result.scorePercent}% ({result.correctCount}/{result.totalQuestions} benar)
              </div>
              {result.badgeIssued ? (
                <div style={{ marginTop: 6, fontSize: 13.5 }}>
                  <Award size={15} style={{ verticalAlign: 'middle' }} /> Badge Terbit: <strong>{result.badgeIssued.title}</strong> · Serial: <code>{result.badgeIssued.certificateSerial}</code>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="module-split-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {quizzes.map((q) => (
              <div key={q.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span className="badge badge-gold">{q.topic}</span>
                  <span className="badge badge-emerald">+{q.maxPoints} poin</span>
                </div>
                <h3 style={{ margin: '8px 0 6px', fontSize: 18 }}>{q.title}</h3>
                <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--text-secondary)' }}>{q.summary}</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { setActiveId(q.id); setResult(null); setAnswers({}); }}>
                  Mulai Kuis ({q.questions.length} Soal)
                </button>
              </div>
            ))}
          </div>

          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Galeri Badge Saya</h2>
            {!progress || progress.badges.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Selesaikan salah satu kuis di kiri untuk meraih badge moderasi pertama Anda.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {progress.badges.map((b) => (
                  <div key={b.certificateSerial} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-soft)' }}>
                    <div style={{ fontWeight: 800 }}><Award size={14} style={{ verticalAlign: 'middle', color: 'var(--accent)' }} /> {b.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Serial: <code>{b.certificateSerial}</code></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModulePageShell>
  );
};

/* ===================================
 * 12. GREEN ISLAM (/modules/green)
 * =================================== */
export const GreenIslamModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [challenges, setChallenges] = useState<Awaited<ReturnType<typeof webApi.getGreenChallenges>>['data']['items']>([]);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof webApi.getGreenSummary>>['data'] | null>(null);
  const [category, setCategory] = useState<'waste_reduction' | 'water_saving' | 'electricity_saving' | 'tree_planting' | 'clean_campaign'>('water_saving');
  const [title, setTitle] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [unit, setUnit] = useState('liter');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setChallenges((await webApi.getGreenChallenges()).data.items);
    if (session) setSummary((await webApi.getGreenSummary()).data);
  }, [session]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin('/modules/green');
      return;
    }
    try {
      const res = await webApi.logGreenAction({
        category,
        title: title.trim(),
        quantity: Math.max(0.1, Number(quantity) || 1),
        unit: unit.trim() || 'kali',
        evidenceNote: evidenceNote.trim(),
      });
      setTitle('');
      setEvidenceNote('');
      setMsg({ ok: true, text: `Aksi hijau tercatat! +${res.data.ecoPointsAwarded} Eco Points.` });
      await load();
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof WebApiError ? e2.message : 'Gagal mencatat aksi hijau.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="green"
      title="Green Islam Ecotheology"
      category="Komunitas & Sosial"
      gradient="linear-gradient(135deg, rgba(20,83,45,0.95) 0%, rgba(16,185,129,0.88) 100%)"
      icon={Leaf}
      heroStat={{
        label: 'Eco Points Anda',
        value: `${summary?.totalEcoPoints ?? 0} Poin`,
        sub: `${summary?.totalActions ?? 0} aksi · ${summary?.badges.length ?? 0} badge lingkungan`,
      }}
    >
      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form onSubmit={(e) => void handleLog(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Catat Aksi Ramah Lingkungan</h2>
            {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{msg.text}</div> : null}
            <div className="grid-2" style={{ gap: 10 }}>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                <option value="water_saving">Hemat Air Wudu / Rumah</option>
                <option value="waste_reduction">Kurangi Sampah Plastik</option>
                <option value="electricity_saving">Hemat Listrik</option>
                <option value="tree_planting">Tanam Pohon</option>
                <option value="clean_campaign">Aksi Bersih Lingkungan</option>
              </select>
              <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul aksi hijau" />
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <input className="input" type="number" step="0.1" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Jumlah" />
              <input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Satuan (liter/pohon/jam)" />
            </div>
            <textarea className="textarea" rows={2} required minLength={8} value={evidenceNote} onChange={(e) => setEvidenceNote(e.target.value)} placeholder="Ceritakan singkat aksi hijau yang sudah Anda lakukan (min. 8 huruf)..." />
            <button type="submit" className="btn btn-primary">{session ? 'Simpan & Klaim Eco Points' : 'Masuk untuk Mencatat Aksi'}</button>
          </form>

          {summary && summary.items.length > 0 ? (
            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Riwayat Aksi Hijau Saya ({summary.items.length})</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {summary.items.map((a) => (
                  <div key={a.id} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{a.title}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{a.quantity} {a.unit} · {new Date(a.recordedAtServer).toLocaleDateString('id-ID')}</div>
                    </div>
                    <span className="badge badge-emerald">+{a.ecoPointsAwarded} Eco</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Tantangan Harian (Klik untuk Isi Otomatis)</h2>
          {challenges.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className="card card-interactive"
              style={{ textAlign: 'left', color: 'inherit', width: '100%' }}
              onClick={() => {
                setTitle(ch.title);
                setUnit(ch.defaultUnit);
                if (['water_saving', 'waste_reduction', 'electricity_saving', 'tree_planting', 'clean_campaign'].includes(ch.category)) {
                  setCategory(ch.category as typeof category);
                }
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong>{ch.title}</strong>
                <span className="badge badge-gold">+{ch.ecoPoints} Eco</span>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>{ch.description}</p>
            </button>
          ))}
        </div>
      </div>
    </ModulePageShell>
  );
};

/* =======================================
 * 13. SMART VOLUNTEER (/modules/volunteer)
 * ======================================= */
export const VolunteerModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const [events, setEvents] = useState<Awaited<ReturnType<typeof webApi.getVolunteerEvents>>['data']>([]);
  const [mine, setMine] = useState<Awaited<ReturnType<typeof webApi.getMyVolunteerRegistrations>>['data']>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setEvents((await webApi.getVolunteerEvents()).data);
    if (session) setMine((await webApi.getMyVolunteerRegistrations()).data);
  }, [session]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const handleRegister = async (slug: string) => {
    if (!session) {
      onRequireLogin('/modules/volunteer');
      return;
    }
    try {
      const res = await webApi.registerVolunteer(slug);
      setMsg({ ok: true, text: `Berhasil terdaftar! Serial Sertifikat: ${res.data.certificateSerial}` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof WebApiError ? e.message : 'Gagal mendaftar relawan.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="volunteer"
      title="Smart Volunteer Hub"
      category="Komunitas & Sosial"
      gradient="linear-gradient(135deg, rgba(180,83,9,0.9) 0%, rgba(6,78,59,0.94) 100%)"
      icon={Users}
      heroStat={{
        label: 'Pendaftaran Anda',
        value: `${mine.length} Program`,
        sub: `${events.length} program relawan tersedia`,
      }}
    >
      {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%', marginBottom: 16 }}>{msg.text}</div> : null}

      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {events.map((ev) => (
            <article key={ev.slug} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span className="badge badge-gold">{ev.category}</span>
                <span className="badge badge-info">Kuota {ev.quota} orang</span>
              </div>
              <h3 style={{ margin: 0, fontSize: 18 }}>{ev.title}</h3>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ev.location} · {ev.schedule} · Mitra: {ev.partner}</div>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{ev.summary}</p>
              <button type="button" className="btn btn-primary btn-sm" style={{ width: 'fit-content' }} onClick={() => void handleRegister(ev.slug)}>
                {session ? 'Daftar Sebagai Relawan' : 'Masuk untuk Mendaftar'}
              </button>
            </article>
          ))}
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Tiket &amp; Serial Sertifikat Saya</h2>
          {!session ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              <Lock size={14} style={{ verticalAlign: 'middle' }} /> Masuk akun untuk melihat pendaftaran relawan Anda.
            </div>
          ) : mine.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Anda belum terdaftar di kegiatan relawan mana pun.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {mine.map((r) => (
                <div key={r.id} style={{ padding: 12, borderRadius: 14, background: 'var(--primary-soft)' }}>
                  <strong>{r.eventTitle}</strong>
                  <div style={{ fontSize: 12, marginTop: 4 }}>Serial: <code>{r.certificateSerial}</code></div>
                  <span className="badge badge-emerald" style={{ marginTop: 6 }}>{r.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModulePageShell>
  );
};

/* =================================
 * 14. SMART FAMILY (/modules/family)
 * ================================= */
export const FamilyModulePage: React.FC<ModulePageProps> = ({ session, onRequireLogin }) => {
  const navigate = useNavigate();
  const [guides, setGuides] = useState<Awaited<ReturnType<typeof webApi.getFamilyGuides>>['data']>([]);
  const [reminders, setReminders] = useState<Awaited<ReturnType<typeof webApi.getFamilyReminders>>['data']>([]);
  const [title, setTitle] = useState('');
  const [assignedTo, setAssignedTo] = useState('Seluruh Keluarga');
  const [scheduleLabel, setScheduleLabel] = useState('Setiap Maghrib');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setGuides((await webApi.getFamilyGuides()).data);
    if (session) setReminders((await webApi.getFamilyReminders()).data);
  }, [session]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin('/modules/family');
      return;
    }
    try {
      await webApi.createFamilyReminder({
        title: title.trim(),
        category: 'ibadah_keluarga',
        assignedTo: assignedTo.trim() || 'Keluarga',
        scheduleLabel: scheduleLabel.trim() || 'Harian',
      });
      setTitle('');
      setMsg({ ok: true, text: 'Agenda keluarga berhasil disimpan!' });
      await load();
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof WebApiError ? e2.message : 'Gagal menyimpan agenda.' });
    }
  };

  return (
    <ModulePageShell
      toolKey="family"
      title="Smart Family Sakinah"
      category="Komunitas & Sosial"
      gradient="linear-gradient(135deg, rgba(6,78,59,0.94) 0%, rgba(15,118,110,0.88) 55%, rgba(201,162,39,0.85) 100%)"
      icon={Users}
      heroStat={{
        label: 'Agenda Keluarga Aktif',
        value: `${reminders.length} Agenda`,
        sub: `${reminders.filter((r) => r.completed).length} sudah selesai`,
      }}
    >
      <div className="module-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form onSubmit={(e) => void handleAdd(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Buat Pengingat Ibadah Keluarga</h2>
            {msg ? <div className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`} style={{ padding: 10, borderRadius: 10, width: '100%' }}>{msg.text}</div> : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['Tadarus bersama habis Maghrib', 'Kajian keluarga akhir pekan', 'Sedekah subuh Jumat'].map((t) => (
                <button key={t} type="button" className="btn btn-outline btn-sm" onClick={() => setTitle(t)}>+ {t}</button>
              ))}
            </div>
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul agenda keluarga" />
            <div className="grid-2" style={{ gap: 10 }}>
              <input className="input" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Penanggung jawab" />
              <input className="input" value={scheduleLabel} onChange={(e) => setScheduleLabel(e.target.value)} placeholder="Jadwal rutin" />
            </div>
            <button type="submit" className="btn btn-primary">{session ? 'Simpan Agenda Keluarga' : 'Masuk untuk Menyimpan'}</button>
          </form>

          <div className="card">
            <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Daftar Agenda ({reminders.length})</h3>
            {reminders.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Belum ada agenda keluarga tercatat.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {reminders.map((r) => (
                  <div key={r.id} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <strong style={{ textDecoration: r.completed ? 'line-through' : 'none' }}>{r.title}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.assignedTo} · {r.scheduleLabel}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className={`btn btn-sm ${r.completed ? 'btn-primary' : 'btn-outline'}`} onClick={() => void webApi.toggleFamilyReminder(r.id).then(load)}>
                        <CheckCircle2 size={13} /> {r.completed ? 'Selesai' : 'Tandai'}
                      </button>
                      <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => void webApi.deleteFamilyReminder(r.id).then(load)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Panduan Keluarga Sakinah</h2>
          {guides.map((g) => (
            <div key={g.id} className="card">
              <strong style={{ fontSize: 16 }}>{g.title}</strong>
              <p style={{ margin: '6px 0 8px', fontSize: 13, color: 'var(--text-secondary)' }}>{g.summary}</p>
              <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 }}>
                {(g.tips ?? []).map((t, i) => <li key={i}>{t}</li>)}
              </ul>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigate(`/ai?q=${encodeURIComponent(`Berikan saran Islami seputar "${g.title}"`)}`)}
              >
                <Sparkles size={12} /> Diskusikan di AI
              </button>
            </div>
          ))}
        </div>
      </div>
    </ModulePageShell>
  );
};
