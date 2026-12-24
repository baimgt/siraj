import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Leaf,
  Lock,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { SirajSession, webApi, WebApiError } from '../services/api';

interface ToolProps {
  session: SirajSession | null;
  onRequireLogin: () => void;
}

const LoginPrompt: React.FC<{ text: string; onRequireLogin: () => void }> = ({
  text,
  onRequireLogin,
}) => (
  <div
    className="card"
    style={{
      background: 'var(--accent-soft)',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      padding: 16,
      flexWrap: 'wrap',
    }}
  >
    <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>{text}</div>
    <button type="button" className="btn btn-primary btn-sm" onClick={onRequireLogin}>
      <Lock size={13} /> Masuk Akun
    </button>
  </div>
);

const StatusBanner: React.FC<{ msg: { ok: boolean; text: string } | null }> = ({ msg }) =>
  msg ? (
    <div
      className={`badge ${msg.ok ? 'badge-emerald' : 'badge-danger'}`}
      style={{ padding: '10px 12px', borderRadius: 12, width: '100%', fontSize: 12.5 }}
    >
      {msg.text}
    </div>
  ) : null;

const CHECKLIST_ITEMS = [
  ['subuh', 'Salat Subuh'],
  ['dzuhur', 'Salat Dzuhur'],
  ['ashar', 'Salat Ashar'],
  ['maghrib', 'Salat Maghrib'],
  ['isya', 'Salat Isya'],
  ['tilawah', 'Tilawah Al-Qur’an'],
  ['dzikirPagiPetang', 'Dzikir Pagi/Petang'],
  ['sedekahHarian', 'Sedekah Harian'],
  ['puasaSunah', 'Puasa Sunah'],
] as const;

export const IbadahTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [guides, setGuides] = useState<Awaited<ReturnType<typeof webApi.getIbadahGuides>>['data']['items']>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const g = await webApi.getIbadahGuides();
      setGuides(g.data.items);
      if (session) {
        const c = await webApi.getIbadahChecklist();
        setChecklist(c.data.checklist || {});
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat panduan ibadah.' });
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleItem = async (key: string) => {
    if (!session) {
      onRequireLogin();
      return;
    }
    const nextVal = !checklist[key];
    setChecklist((prev) => ({ ...prev, [key]: nextVal }));
    try {
      const res = await webApi.updateIbadahChecklist({ [key]: nextVal });
      setChecklist(res.data.checklist);
      setMsg({ ok: true, text: 'Checklist ibadah harian tersimpan.' });
    } catch (err) {
      setChecklist((prev) => ({ ...prev, [key]: !nextVal }));
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menyimpan checklist.' });
    }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: 24 }}>Memuat panduan ibadah...</div>;

  const doneCount = CHECKLIST_ITEMS.filter(([k]) => checklist[k]).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <StatusBanner msg={msg} />
      {!session ? (
        <LoginPrompt text="Masuk untuk menyimpan checklist ibadah harian Anda ke server." onRequireLogin={onRequireLogin} />
      ) : null}

      <div className="card" style={{ background: 'var(--bg-soft)', padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong>Checklist Ibadah Hari Ini</strong>
          <span className="badge badge-emerald">{doneCount}/{CHECKLIST_ITEMS.length} selesai</span>
        </div>
        <div className="grid-3" style={{ gap: 8 }}>
          {CHECKLIST_ITEMS.map(([k, label]) => {
            const active = Boolean(checklist[k]);
            return (
              <button
                key={k}
                type="button"
                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => void toggleItem(k)}
                style={{ justifyContent: 'flex-start' }}
              >
                <CheckCircle2 size={14} /> {label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {guides.map((g) => (
          <div key={g.id} className="card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong>{g.title}</strong>
              <span className="badge badge-gold">{g.category}</span>
            </div>
            {g.arabic ? <div className="arabic" style={{ fontSize: 22, color: 'var(--primary)', marginTop: 6 }}>{g.arabic}</div> : null}
            <p style={{ margin: '6px 0 8px', fontSize: 13, color: 'var(--text-secondary)' }}>{g.summary}</p>
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.65 }}>
              {g.steps.slice(0, 5).map((s, idx) => <li key={idx}>{s}</li>)}
            </ol>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Rujukan: {g.sourceReference}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AccountingTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof webApi.getTransactions>>['data'] | null>(null);
  const [type, setType] = useState<'income' | 'expense' | 'debt' | 'receivable'>('income');
  const [category, setCategory] = useState('Gaji / Usaha');
  const [amount, setAmount] = useState('100000');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const res = await webApi.getTransactions();
      setData(res.data);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat buku besar.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session) {
    return (
      <LoginPrompt
        text="Smart Accounting bersifat privat & immutable (buku besar tidak bisa dihapus sembarangan). Silakan masuk terlebih dahulu."
        onRequireLogin={onRequireLogin}
      />
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await webApi.createTransaction({
        type,
        category: category.trim() || 'Umum',
        amount: Math.max(1, Number(amount.replace(/[^\d]/g, '')) || 0),
        description: description.trim() || 'Transaksi tercatat',
      });
      setDescription('');
      setMsg({ ok: true, text: 'Transaksi berhasil dicatat ke buku besar immutable!' });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal mencatat transaksi.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReverse = async (id: string) => {
    try {
      await webApi.reverseTransaction(id, 'Koreksi input via SIRAJ Web');
      setMsg({ ok: true, text: 'Jurnal pembalik (reversal) berhasil dibuat.' });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal membuat reversal.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <StatusBanner msg={msg} />
      {data ? (
        <div className="grid-3" style={{ gap: 10 }}>
          <div className="card" style={{ padding: 14, background: 'var(--bg-soft)' }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>SALDO KAS</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>
              Rp {data.summary.balanceIdr.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="card" style={{ padding: 14, background: 'var(--bg-soft)' }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>PEMASUKAN</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>
              Rp {data.summary.totalIncomeIdr.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="card" style={{ padding: 14, background: 'var(--bg-soft)' }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>PENGELUARAN</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--danger)' }}>
              Rp {data.summary.totalExpenseIdr.toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      ) : null}

      <form onSubmit={(e) => void handleAdd(e)} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Catat Transaksi Baru</strong>
        <div className="grid-2" style={{ gap: 8 }}>
          <select className="select" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
            <option value="debt">Utang</option>
            <option value="receivable">Piutang</option>
          </select>
          <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Kategori" required />
        </div>
        <div className="grid-2" style={{ gap: 8 }}>
          <input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Nominal (Rp)" required />
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan transaksi" required />
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          <Plus size={14} /> {busy ? 'Menyimpan...' : 'Catat ke Ledger'}
        </button>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(data?.items ?? []).map((tx) => (
          <div key={tx.id} className="card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                {tx.description} <span className="badge badge-gold">{tx.type}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {tx.referenceCode} · {tx.category} · Status: {tx.status.toUpperCase()}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ color: tx.type === 'expense' ? 'var(--danger)' : 'var(--primary)' }}>
                Rp {tx.amount.toLocaleString('id-ID')}
              </strong>
              {tx.status === 'posted' ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleReverse(tx.id)} title="Jurnal Pembalik">
                  <RotateCcw size={13} />
                </button>
              ) : null}
            </div>
          </div>
        ))}
        {data && data.items.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, padding: 12 }}>
            Belum ada transaksi tercatat.
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const MuhasabahTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof webApi.getJournals>>['data'] | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap'>('bersyukur');
  const [selfRating, setSelfRating] = useState(4);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const res = await webApi.getJournals();
      setData(res.data);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat jurnal.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session) {
    return (
      <LoginPrompt
        text="Jurnal Smart Muhasabah dienkripsi AES-256-GCM secara privat per akun. Masuk untuk menulis & membaca jurnal Anda."
        onRequireLogin={onRequireLogin}
      />
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await webApi.createJournal({ title: title.trim(), content: content.trim(), mood, selfRating });
      setTitle('');
      setContent('');
      setMsg({ ok: true, text: 'Jurnal tersimpan aman & terenkripsi di server!' });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menyimpan jurnal.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await webApi.deleteJournal(id);
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menghapus jurnal.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <StatusBanner msg={msg} />
      <form onSubmit={(e) => void handleSave(e)} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Tulis Refleksi Harian (Terenkripsi AES-256-GCM)</strong>
        <input className="input" required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul refleksi malam ini" />
        <textarea className="textarea" rows={3} required minLength={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Tuliskan evaluasi diri & hal yang Anda syukuri..." />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <select className="select" style={{ width: 'auto' }} value={mood} onChange={(e) => setMood(e.target.value as typeof mood)}>
            <option value="tenang">Tenang</option>
            <option value="bersyukur">Bersyukur</option>
            <option value="reflektif">Reflektif</option>
            <option value="lelah">Lelah</option>
            <option value="berharap">Berharap</option>
          </select>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setSelfRating(n)}>
                <Star size={14} fill={n <= selfRating ? '#C9A227' : 'none'} color={n <= selfRating ? '#C9A227' : undefined} />
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Simpan Jurnal</button>
        </div>
      </form>

      {(data?.items ?? []).map((j) => (
        <div key={j.id} className="card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>{j.title}</strong>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="badge badge-emerald">{j.mood}</span>
              <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => void handleDelete(j.id)}>
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <p style={{ margin: '6px 0 4px', fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{j.content}</p>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {j.entryDateKey} · Rating {j.selfRating}/5
          </div>
        </div>
      ))}
    </div>
  );
};

export const ModerationTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [quizzes, setQuizzes] = useState<Awaited<ReturnType<typeof webApi.getModerationQuizzes>>['data']['items']>([]);
  const [progress, setProgress] = useState<Awaited<ReturnType<typeof webApi.getModerationProgress>>['data'] | null>(null);
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Awaited<ReturnType<typeof webApi.submitModerationQuiz>>['data'] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const q = await webApi.getModerationQuizzes();
      setQuizzes(q.data.items);
      if (session) {
        const p = await webApi.getModerationProgress();
        setProgress(p.data);
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat kuis moderasi.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId);

  const handleSubmit = async () => {
    if (!session) {
      onRequireLogin();
      return;
    }
    if (!activeQuiz) return;
    const arr = activeQuiz.questions.map((_, i) => answers[i] ?? 0);
    try {
      const res = await webApi.submitModerationQuiz(activeQuiz.id, arr);
      setResult(res.data);
      setMsg({ ok: true, text: `Skor Anda: ${res.data.scorePercent}% (+${res.data.pointsAwarded} poin)!` });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal mengirim jawaban kuis.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatusBanner msg={msg} />
      {progress ? (
        <div className="card" style={{ background: 'var(--bg-soft)', padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong>Level {progress.level}</strong> · {progress.totalPoints} Poin Literasi
          </div>
          <span className="badge badge-gold"><Award size={12} /> {progress.badges.length} Badge</span>
        </div>
      ) : null}

      {activeQuiz ? (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>{activeQuiz.title}</strong>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { setActiveQuizId(null); setResult(null); setAnswers({}); }}>
              Kembali
            </button>
          </div>
          {activeQuiz.questions.map((q) => (
            <div key={q.index} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{q.index + 1}. {q.prompt}</div>
              {q.options.map((opt, optIdx) => (
                <button
                  key={optIdx}
                  type="button"
                  className={`btn btn-sm ${answers[q.index] === optIdx ? 'btn-primary' : 'btn-outline'}`}
                  style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                  onClick={() => setAnswers((p) => ({ ...p, [q.index]: optIdx }))}
                >
                  {opt}
                </button>
              ))}
            </div>
          ))}
          <button type="button" className="btn btn-primary" onClick={() => void handleSubmit()}>
            Kirim Jawaban Kuis
          </button>
          {result ? (
            <div className="card" style={{ background: 'var(--primary-soft)', padding: 14 }}>
              <strong>Skor: {result.scorePercent}% ({result.correctCount}/{result.totalQuestions} benar)</strong>
              {result.badgeIssued ? (
                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                  Badge: <strong>{result.badgeIssued.title}</strong> ({result.badgeIssued.certificateSerial})
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        quizzes.map((q) => (
          <div key={q.id} className="card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong>{q.title}</strong>
              <span className="badge badge-emerald">+{q.maxPoints} poin</span>
            </div>
            <p style={{ margin: '6px 0 10px', fontSize: 13, color: 'var(--text-secondary)' }}>{q.summary}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setActiveQuizId(q.id); setResult(null); setAnswers({}); }}>
              Mulai Kuis
            </button>
          </div>
        ))
      )}
    </div>
  );
};

export const GreenIslamTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [challenges, setChallenges] = useState<Awaited<ReturnType<typeof webApi.getGreenChallenges>>['data']['items']>([]);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof webApi.getGreenSummary>>['data'] | null>(null);
  const [category, setCategory] = useState<'waste_reduction' | 'water_saving' | 'electricity_saving' | 'tree_planting' | 'clean_campaign'>('water_saving');
  const [title, setTitle] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [unit, setUnit] = useState('liter');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const c = await webApi.getGreenChallenges();
      setChallenges(c.data.items);
      if (session) {
        const s = await webApi.getGreenSummary();
        setSummary(s.data);
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat Green Islam.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin();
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
      setMsg({ ok: true, text: `Aksi tercatat! +${res.data.ecoPointsAwarded} Eco Points.` });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal mencatat aksi.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatusBanner msg={msg} />
      {summary ? (
        <div className="card" style={{ background: 'var(--primary-soft)', padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span><strong>{summary.totalEcoPoints} Eco Points</strong> ({summary.totalActions} aksi)</span>
          <span className="badge badge-emerald"><Leaf size={12} /> {summary.badges.length} Badge</span>
        </div>
      ) : null}

      <form onSubmit={(e) => void handleLog(e)} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <strong>Catat Aksi Hijau Hari Ini</strong>
        <div className="grid-2" style={{ gap: 8 }}>
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
            <option value="water_saving">Hemat Air</option>
            <option value="waste_reduction">Kurangi Sampah</option>
            <option value="electricity_saving">Hemat Listrik</option>
            <option value="tree_planting">Tanam Pohon</option>
            <option value="clean_campaign">Aksi Bersih</option>
          </select>
          <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul aksi (mis. Hemat air wudu)" />
        </div>
        <div className="grid-2" style={{ gap: 8 }}>
          <input className="input" type="number" step="0.1" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Jumlah" />
          <input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Satuan (liter/pohon)" />
        </div>
        <input className="input" required minLength={8} value={evidenceNote} onChange={(e) => setEvidenceNote(e.target.value)} placeholder="Catatan bukti kegiatan (min. 8 karakter)" />
        <button type="submit" className="btn btn-primary btn-sm">Simpan Aksi Green Islam</button>
      </form>

      {challenges.map((ch) => (
        <div key={ch.id} className="card" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>{ch.title}</strong>
            <span className="badge badge-gold">+{ch.ecoPoints} Eco</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{ch.description}</div>
        </div>
      ))}
    </div>
  );
};

export const MuslimFinanceTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [edu, setEdu] = useState<Awaited<ReturnType<typeof webApi.getMuslimFinanceEducation>>['data'] | null>(null);
  const [goals, setGoals] = useState<Awaited<ReturnType<typeof webApi.getFinanceGoals>>['data']>([]);
  const [goalTitle, setGoalTitle] = useState('Tabungan Umrah');
  const [target, setTarget] = useState('35000000');
  const [saved, setSaved] = useState('5000000');
  const [months, setMonths] = useState('24');
  const [sim, setSim] = useState<Awaited<ReturnType<typeof webApi.simulateFinanceGoal>>['data'] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await webApi.getMuslimFinanceEducation();
      setEdu(r.data);
      if (session) {
        const g = await webApi.getFinanceGoals();
        setGoals(g.data);
      }
    } catch {
      setMsg({ ok: false, text: 'Gagal memuat edukasi keuangan syariah.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSim = async () => {
    try {
      const res = await webApi.simulateFinanceGoal({
        title: goalTitle.trim() || 'Target Syariah',
        targetAmountIdr: Math.max(10000, Number(target.replace(/[^\d]/g, '')) || 0),
        savedAmountIdr: Math.max(0, Number(saved.replace(/[^\d]/g, '')) || 0),
        targetMonths: Math.max(1, Number(months) || 12),
      });
      setSim(res.data);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menghitung simulasi.' });
    }
  };

  const handleSave = async () => {
    if (!session) {
      onRequireLogin();
      return;
    }
    try {
      await webApi.saveFinanceGoal({
        title: goalTitle.trim() || 'Target Syariah',
        targetAmountIdr: Math.max(10000, Number(target.replace(/[^\d]/g, '')) || 0),
        savedAmountIdr: Math.max(0, Number(saved.replace(/[^\d]/g, '')) || 0),
        targetMonths: Math.max(1, Number(months) || 12),
      });
      setMsg({ ok: true, text: 'Target keuangan syariah berhasil disimpan!' });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menyimpan target.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatusBanner msg={msg} />
      <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <strong>Simulasi Target Keuangan Halal</strong>
        <input className="input" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Nama tujuan (mis. Umrah / Pendidikan)" />
        <div className="grid-3" style={{ gap: 8 }}>
          <input className="input" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Target (Rp)" />
          <input className="input" value={saved} onChange={(e) => setSaved(e.target.value)} placeholder="Sudah ada (Rp)" />
          <input className="input" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="Bulan" />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleSim()}>Hitung Simulasi</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleSave()}>Simpan Target</button>
        </div>
        {sim ? (
          <div style={{ background: 'var(--bg-soft)', padding: 12, borderRadius: 12, fontSize: 13 }}>
            Rekomendasi nabung per bulan: <strong style={{ color: 'var(--primary)' }}>Rp {sim.recommendedMonthlyIdr.toLocaleString('id-ID')}</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: 4 }}>{sim.syariahNote}</div>
          </div>
        ) : null}
      </div>

      {goals.length > 0 ? (
        <div className="card" style={{ background: 'var(--bg-soft)', padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong>Target Keuangan Tersimpan Saya ({goals.length})</strong>
          {goals.map((g) => (
            <div key={g.id} style={{ padding: 10, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <strong>{g.title}</strong>
                <span className="badge badge-emerald">{g.progressPercent}%</span>
              </div>
              <div className="progress-track" style={{ margin: '6px 0' }}>
                <div className="progress-fill" style={{ width: `${g.progressPercent}%` }} />
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Rp {g.savedAmountIdr.toLocaleString('id-ID')} / Rp {g.targetAmountIdr.toLocaleString('id-ID')} · Saran: Rp {g.recommendedMonthlyIdr.toLocaleString('id-ID')}/bln
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {(edu?.akads ?? []).map((a) => (
        <div key={a.name} className="card" style={{ padding: 12 }}>
          <strong>{a.name}</strong>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{a.principle} — {a.useCase}</div>
        </div>
      ))}
    </div>
  );
};

export const VolunteerTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [events, setEvents] = useState<Awaited<ReturnType<typeof webApi.getVolunteerEvents>>['data']>([]);
  const [mine, setMine] = useState<Awaited<ReturnType<typeof webApi.getMyVolunteerRegistrations>>['data']>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const ev = await webApi.getVolunteerEvents();
      setEvents(ev.data);
      if (session) {
        const m = await webApi.getMyVolunteerRegistrations();
        setMine(m.data);
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat program relawan.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRegister = async (slug: string) => {
    if (!session) {
      onRequireLogin();
      return;
    }
    try {
      const res = await webApi.registerVolunteer(slug);
      setMsg({ ok: true, text: `Terdaftar! Serial Sertifikat: ${res.data.certificateSerial}` });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal mendaftar relawan.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatusBanner msg={msg} />
      {mine.length > 0 ? (
        <div className="card" style={{ background: 'var(--primary-soft)', padding: 12 }}>
          <strong>Pendaftaran Saya ({mine.length})</strong>
          {mine.map((r) => (
            <div key={r.id} style={{ fontSize: 12.5, marginTop: 4 }}>
              • {r.eventTitle} — <code>{r.certificateSerial}</code>
            </div>
          ))}
        </div>
      ) : null}

      {events.map((ev) => (
        <div key={ev.slug} className="card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="badge badge-gold">{ev.category}</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Kuota {ev.quota}</span>
          </div>
          <div style={{ fontWeight: 800, marginTop: 6 }}>{ev.title}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{ev.location} · {ev.schedule}</div>
          <p style={{ margin: '6px 0 10px', fontSize: 13 }}>{ev.summary}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleRegister(ev.slug)}>
            Daftar Relawan
          </button>
        </div>
      ))}
    </div>
  );
};

export const FamilyTool: React.FC<ToolProps> = ({ session, onRequireLogin }) => {
  const [guides, setGuides] = useState<Awaited<ReturnType<typeof webApi.getFamilyGuides>>['data']>([]);
  const [reminders, setReminders] = useState<Awaited<ReturnType<typeof webApi.getFamilyReminders>>['data']>([]);
  const [title, setTitle] = useState('');
  const [assignedTo, setAssignedTo] = useState('Seluruh Keluarga');
  const [scheduleLabel, setScheduleLabel] = useState('Setiap Maghrib');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const g = await webApi.getFamilyGuides();
      setGuides(g.data);
      if (session) {
        const r = await webApi.getFamilyReminders();
        setReminders(r.data);
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal memuat Smart Family.' });
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireLogin();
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
      setMsg({ ok: true, text: 'Agenda keluarga berhasil ditambahkan!' });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof WebApiError ? err.message : 'Gagal menambah agenda.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatusBanner msg={msg} />
      <form onSubmit={(e) => void handleAdd(e)} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong><Users size={15} style={{ verticalAlign: 'middle' }} /> Tambah Agenda Keluarga</strong>
        <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Tadarus bersama habis Maghrib" />
        <div className="grid-2" style={{ gap: 8 }}>
          <input className="input" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Penanggung jawab" />
          <input className="input" value={scheduleLabel} onChange={(e) => setScheduleLabel(e.target.value)} placeholder="Jadwal" />
        </div>
        <button type="submit" className="btn btn-primary btn-sm">Simpan Agenda</button>
      </form>

      {reminders.map((r) => (
        <div key={r.id} className="card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <strong style={{ textDecoration: r.completed ? 'line-through' : 'none' }}>{r.title}</strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.assignedTo} · {r.scheduleLabel}</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void webApi.toggleFamilyReminder(r.id).then(load)}>
              {r.completed ? 'Batal' : 'Selesai'}
            </button>
            <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => void webApi.deleteFamilyReminder(r.id).then(load)}>
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      ))}

      {guides.map((g) => (
        <div key={g.id} className="card" style={{ padding: 12 }}>
          <strong>{g.title}</strong>
          <p style={{ margin: '4px 0 6px', fontSize: 12.5, color: 'var(--text-secondary)' }}>{g.summary}</p>
        </div>
      ))}
    </div>
  );
};
