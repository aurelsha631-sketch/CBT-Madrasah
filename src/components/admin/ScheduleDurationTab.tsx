import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  Calendar,
  Save,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Timer,
  Users,
  Activity,
} from 'lucide-react';
import {
  DEFAULT_RANDOMIZE_ANSWERS,
  type AdminOverviewResponse,
  type Exam,
} from '../../types/cbt';

interface ScheduleDurationTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

interface ScheduleDraft {
  exam_date: string;
  start_time_window: string;
  end_time_window: string;
  session_label: string;
  duration_minutes: number;
  is_active: boolean;
}

const DURATION_PRESETS = [30, 45, 60, 90, 120];

function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildDraftMap(exams: Exam[]): Record<string, ScheduleDraft> {
  const map: Record<string, ScheduleDraft> = {};
  for (const ex of exams) {
    map[ex.id] = {
      exam_date: ex.exam_date,
      start_time_window: ex.start_time_window ?? '08:00',
      end_time_window: ex.end_time_window ?? '10:00',
      session_label: ex.session_label ?? 'Sesi 1 — Pagi',
      duration_minutes: ex.duration_minutes,
      is_active: ex.is_active,
    };
  }
  return map;
}

export function ScheduleDurationTab({
  overview,
  adminToken,
  onRefresh,
}: ScheduleDurationTabProps) {
  const [drafts, setDrafts] = useState<Record<string, ScheduleDraft>>(() =>
    buildDraftMap(overview.exams),
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  // Quick Add Schedule Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newStart, setNewStart] = useState('08:00');
  const [newEnd, setNewEnd] = useState('10:00');
  const [newSessionLabel, setNewSessionLabel] = useState('Sesi 1 — Pagi');
  const [newDuration, setNewDuration] = useState('60');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setDrafts(buildDraftMap(overview.exams));
  }, [overview.exams]);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const updateDraft = (examId: string, patch: Partial<ScheduleDraft>) => {
    setDrafts((prev) => {
      const base = prev[examId];
      if (!base) return prev;
      return { ...prev, [examId]: { ...base, ...patch } };
    });
  };

  const isDirty = (ex: Exam): boolean => {
    const d = drafts[ex.id];
    if (!d) return false;
    return (
      d.exam_date !== ex.exam_date ||
      d.start_time_window !== (ex.start_time_window ?? '08:00') ||
      d.end_time_window !== (ex.end_time_window ?? '10:00') ||
      d.session_label !== (ex.session_label ?? 'Sesi 1 — Pagi') ||
      d.duration_minutes !== ex.duration_minutes ||
      d.is_active !== ex.is_active
    );
  };

  const handleSaveSchedule = async (ex: Exam) => {
    const d = drafts[ex.id];
    if (!d) return;
    setSavingId(ex.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/exams/${ex.id}/schedule`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          exam_date: d.exam_date,
          start_time_window: d.start_time_window,
          end_time_window: d.end_time_window,
          session_label: d.session_label.trim() || 'Sesi 1 — Pagi',
          duration_minutes: Math.max(5, Math.min(360, Number(d.duration_minutes) || 60)),
          is_active: d.is_active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan jadwal & durasi.' });
        return;
      }
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Jadwal & durasi "${ex.subject_name}" (${d.duration_minutes} menit) berhasil diperbarui.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/exams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          subject_name: newSubject.trim(),
          title: newTitle.trim() || `Ujian ${newSubject.trim()}`,
          exam_date: newDate,
          start_time_window: newStart,
          end_time_window: newEnd,
          session_label: newSessionLabel.trim() || 'Sesi 1 — Pagi',
          duration_minutes: Math.max(5, Math.min(360, Number(newDuration) || 60)),
          passing_score: overview.institution.default_passing_score,
          is_active: true,
          randomize_questions: false,
          randomize_answers: { ...DEFAULT_RANDOMIZE_ANSWERS },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal membuat jadwal ujian baru.' });
        return;
      }
      setAddOpen(false);
      setNewSubject('');
      setNewTitle('');
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Jadwal & durasi ujian baru berhasil ditambahkan.' });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setCreating(false);
    }
  };

  const activeExamsCount = overview.exams.filter((e) => e.is_active).length;
  const avgDuration =
    overview.exams.length > 0
      ? Math.round(
          overview.exams.reduce((acc, e) => acc + e.duration_minutes, 0) / overview.exams.length,
        )
      : 0;
  const ongoingSessions = overview.sessions.filter((s) => !s.is_completed);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-400" />
            <span>Jadwal &amp; Durasi Ujian</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Atur tanggal pelaksanaan, rentang jam sesi, durasi pengerjaan per mata pelajaran, serta pantau sisa waktu sesi peserta aktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-lg bg-[#111827] border border-slate-800 font-mono text-xs text-slate-200 tabular-nums flex items-center gap-2">
            <Timer className="w-3.5 h-3.5 text-blue-400" />
            <span>
              {nowClock.toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}{' '}
              WIB
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Jadwal</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Paket Terjadwal</p>
          <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
            {overview.exams.length}
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Jadwal Status Aktif</p>
          <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            {activeExamsCount}
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Rata-rata Durasi</p>
          <p className="font-mono text-2xl font-bold text-blue-400 tabular-nums mt-1">
            {avgDuration} <span className="text-xs font-normal text-slate-400">menit</span>
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Sesi Berjalan Saat Ini</p>
          <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums mt-1">
            {ongoingSessions.length}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/50 border-red-700/60 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Per-Exam Schedule & Duration Cards */}
      <div className="space-y-4">
        {overview.exams.length === 0 ? (
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
            Belum ada jadwal ujian. Klik &ldquo;Tambah Jadwal&rdquo; untuk membuat sesi baru.
          </div>
        ) : (
          overview.exams.map((ex) => {
            const d = drafts[ex.id];
            if (!d) return null;
            const changed = isDirty(ex);
            const busy = savingId === ex.id;

            return (
              <section
                key={ex.id}
                className={`bg-[#111827] border rounded-xl p-5 space-y-4 transition-colors ${
                  changed ? 'border-blue-500/70' : 'border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-sm font-bold text-white">
                        {ex.subject_name}
                      </h3>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {ex.question_count ?? 0} butir soal
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{ex.title}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateDraft(ex.id, { is_active: !d.is_active })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        d.is_active
                          ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {d.is_active ? 'Sesi Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !changed}
                      onClick={() => void handleSaveSchedule(ex)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{busy ? 'Menyimpan...' : 'Simpan Jadwal'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Tanggal Pelaksanaan
                      </span>
                    </label>
                    <input
                      type="date"
                      value={d.exam_date}
                      onChange={(e) => updateDraft(ex.id, { exam_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Label Sesi / Gelombang
                    </label>
                    <input
                      type="text"
                      value={d.session_label}
                      onChange={(e) => updateDraft(ex.id, { session_label: e.target.value })}
                      placeholder="Sesi 1 — Pagi"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="md:col-span-3 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">
                        Jam Mulai
                      </label>
                      <input
                        type="time"
                        value={d.start_time_window}
                        onChange={(e) => updateDraft(ex.id, { start_time_window: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">
                        Jam Selesai
                      </label>
                      <input
                        type="time"
                        value={d.end_time_window}
                        onChange={(e) => updateDraft(ex.id, { end_time_window: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Durasi Ujian (Menit)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={5}
                        max={360}
                        value={d.duration_minutes}
                        onChange={(e) =>
                          updateDraft(ex.id, { duration_minutes: Number(e.target.value) || 5 })
                        }
                        className="w-24 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
                      />
                      <span className="text-xs text-slate-400">menit</span>
                    </div>
                  </div>
                </div>

                {/* Quick Duration Presets */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] text-slate-400 mr-1">Preset Durasi Cepat:</span>
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => updateDraft(ex.id, { duration_minutes: mins })}
                      className={`px-2.5 py-1 rounded-md border font-mono text-[11px] tabular-nums transition-colors ${
                        d.duration_minutes === mins
                          ? 'bg-blue-600/20 border-blue-500 text-blue-300 font-semibold'
                          : 'bg-[#0B1120] border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {mins} mnt
                    </button>
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Live Ongoing Sessions Monitor */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-sm font-bold text-white">
              Pemantauan Durasi Sesi Peserta Berlangsung
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {ongoingSessions.length} peserta aktif
          </span>
        </div>

        {ongoingSessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <Users className="w-5 h-5 text-slate-600" />
            <span>Belum ada peserta yang sedang mengerjakan ujian saat ini.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 font-semibold">
                  <th className="py-3 px-4">No. Peserta &amp; Nama</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4 text-right">Progres</th>
                  <th className="py-3 px-4 text-right">Sisa Waktu</th>
                  <th className="py-3 px-4 text-right">Pelanggaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {ongoingSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-white">{s.full_name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{s.exam_number}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-200">{s.subject_name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {s.answered_count}/{s.total_questions} soal
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-300">
                      {formatRemaining(s.remaining_seconds)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {s.violations_count}/2
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quick Create Schedule Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="max-w-lg w-full bg-[#111827] border border-slate-700 rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <h3 className="font-display text-base font-bold text-white">
                Tambah Jadwal &amp; Durasi Ujian
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Mata Pelajaran
                </label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Contoh: Fisika Terintegrasi"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Judul Paket Ujian
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Contoh: Babak Final — Fisika Terintegrasi"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Tanggal Ujian
                  </label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={360}
                    required
                    value={newDuration}
                    onChange={(e) => setNewDuration(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    required
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    required
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Label Sesi
                  </label>
                  <input
                    type="text"
                    required
                    value={newSessionLabel}
                    onChange={(e) => setNewSessionLabel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {creating ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
