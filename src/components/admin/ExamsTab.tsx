import { useState, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, X, CheckCircle2, AlertCircle, Shuffle } from 'lucide-react';
import {
  DEFAULT_RANDOMIZE_ANSWERS,
  type AdminOverviewResponse,
  type Exam,
  type RandomizeAnswersConfig,
} from '../../types/cbt';

interface ExamsTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
  onManageQuestions: (examId: string) => void;
  onManageRandomize?: (examId: string) => void;
}

export function ExamsTab({
  overview,
  adminToken,
  onRefresh,
  onManageQuestions,
  onManageRandomize,
}: ExamsTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [title, setTitle] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [passingScore, setPassingScore] = useState(
    String(overview.institution.default_passing_score),
  );
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [isActive, setIsActive] = useState(true);
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [randomizeAnswers, setRandomizeAnswers] = useState<RandomizeAnswersConfig>({
    ...DEFAULT_RANDOMIZE_ANSWERS,
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setSubjectName('');
    setDurationMinutes('60');
    setPassingScore(String(overview.institution.default_passing_score));
    setExamDate(new Date().toISOString().slice(0, 10));
    setIsActive(true);
    setRandomizeQuestions(false);
    setRandomizeAnswers({ ...DEFAULT_RANDOMIZE_ANSWERS });
    setModalOpen(true);
  };

  const openEdit = (ex: Exam) => {
    setEditing(ex);
    setTitle(ex.title);
    setSubjectName(ex.subject_name);
    setDurationMinutes(String(ex.duration_minutes));
    setPassingScore(String(ex.passing_score));
    setExamDate(ex.exam_date);
    setIsActive(ex.is_active);
    setRandomizeQuestions(ex.randomize_questions);
    setRandomizeAnswers({
      ...(ex.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const url = editing ? `/api/admin/exams/${editing.id}` : '/api/admin/exams';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          subject_name: subjectName.trim(),
          duration_minutes: Number(durationMinutes) || 60,
          passing_score: Number(passingScore) || 75,
          exam_date: examDate,
          is_active: isActive,
          randomize_questions: randomizeQuestions,
          randomize_answers: randomizeAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan jadwal ujian.' });
        return;
      }
      setModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: editing ? 'Jadwal ujian berhasil diperbarui.' : 'Jadwal ujian baru berhasil dibuat.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ex: Exam) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/exams/${ex.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: ex.title,
          subject_name: ex.subject_name,
          duration_minutes: ex.duration_minutes,
          passing_score: ex.passing_score,
          exam_date: ex.exam_date,
          is_active: !ex.is_active,
          randomize_questions: ex.randomize_questions,
          randomize_answers: ex.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS,
        }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Gagal mengubah status aktif ujian.' });
    }
  };

  const handleDelete = async (ex: Exam) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/exams/${ex.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menghapus ujian.' });
        return;
      }
      await onRefresh();
      setFeedback({ type: 'ok', text: `Ujian "${ex.subject_name}" telah dihapus.` });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menghapus ujian.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white">
            Manajemen Jadwal &amp; Daftar Ujian
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Atur mata pelajaran aktif, durasi waktu pengerjaan, KKM, dan pengacakan urutan soal.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Jadwal Ujian
        </button>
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

      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4">Mata Pelajaran &amp; Judul</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4 text-right">Durasi</th>
                <th className="py-3 px-4 text-right">KKM</th>
                <th className="py-3 px-4 text-right">Bank Soal</th>
                <th className="py-3 px-4">Acak Soal</th>
                <th className="py-3 px-4">Acak Jawaban</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {overview.exams.map((ex) => {
                const ra = ex.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS;
                const activeRandCount = [
                  ra.multiple_choice,
                  ra.complex_multiple_choice,
                  ra.matching,
                  ra.true_false,
                ].filter(Boolean).length;
                return (
                <tr key={ex.id} className="hover:bg-slate-900/50 transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-white">{ex.subject_name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{ex.title}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-300 whitespace-nowrap">
                    {ex.exam_date}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-200 whitespace-nowrap">
                    {ex.duration_minutes} mnt
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                    {ex.passing_score}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onManageQuestions(ex.id)}
                      className="font-mono tabular-nums text-xs text-blue-400 hover:text-blue-300 underline underline-offset-4"
                    >
                      {ex.question_count ?? 0} butir
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                    {ex.randomize_questions ? (
                      <span className="inline-flex items-center gap-1 text-blue-300">
                        <Shuffle className="w-3.5 h-3.5" /> Acak
                      </span>
                    ) : (
                      <span className="text-slate-500">Urut</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onManageRandomize?.(ex.id)}
                      className={`inline-flex items-center gap-1 font-mono tabular-nums underline underline-offset-4 ${
                        activeRandCount > 0
                          ? 'text-emerald-400 hover:text-emerald-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>{activeRandCount}/4 Tipe</span>
                    </button>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(ex)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                        ex.is_active
                          ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300 hover:bg-emerald-950'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ex.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(ex)}
                        className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white"
                        aria-label={`Edit ${ex.subject_name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(ex)}
                        className="p-1.5 rounded-md hover:bg-red-950/60 text-slate-400 hover:text-red-400"
                        aria-label={`Hapus ${ex.subject_name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Exam Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-w-lg w-full bg-[#111827] border border-slate-700 rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <h3 className="font-display text-base font-bold text-white">
                {editing ? 'Edit Jadwal Ujian' : 'Buat Jadwal Ujian Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama Mata Pelajaran
                </label>
                <input
                  type="text"
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Contoh: Matematika Terintegrasi"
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
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Babak Penyisihan — Matematika Terintegrasi"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={360}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    KKM (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={passingScore}
                    onChange={(e) => setPassingScore(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600"
                  />
                  <span>Status Aktif (ditampilkan di halaman login peserta)</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={randomizeQuestions}
                    onChange={(e) => setRandomizeQuestions(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600"
                  />
                  <span>Acak Urutan Soal per Peserta (Randomize Questions)</span>
                </label>

                <div className="pt-2.5 mt-2 border-t border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-200">
                    Acak Jawaban per Jenis Soal
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        ['multiple_choice', '1. Pilihan Ganda'],
                        ['complex_multiple_choice', '2. Pilihan Ganda Kompleks'],
                        ['matching', '3. Menjodohkan'],
                        ['true_false', '4. Benar / Salah'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-slate-300 cursor-pointer hover:border-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={randomizeAnswers[key]}
                          onChange={(e) =>
                            setRandomizeAnswers((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 rounded accent-blue-600"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
