import { useEffect, useState } from 'react';
import {
  Shuffle,
  CheckCircle2,
  AlertCircle,
  Lock,
  Sparkles,
  Eye,
  X,
  ArrowRight,
  ListChecks,
  CheckSquare,
  GitCompareArrows,
  Scale,
} from 'lucide-react';
import {
  DEFAULT_RANDOMIZE_ANSWERS,
  QUESTION_TYPE_LABELS,
  type AdminOverviewResponse,
  type Exam,
  type OptionKey,
  type Question,
  type RandomizableQuestionType,
  type RandomizeAnswersConfig,
} from '../../types/cbt';
import { MathRenderer } from '../cbt/MathRenderer';

interface RandomizeAnswersTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  initialExamId?: string;
  onRefresh: () => Promise<void>;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

const TYPE_META: Array<{
  key: RandomizableQuestionType;
  number: number;
  label: string;
  description: string;
  effect: string;
  icon: typeof ListChecks;
}> = [
  {
    key: 'multiple_choice',
    number: 1,
    label: 'Pilihan Ganda',
    description: 'Mengacak urutan opsi jawaban A–E secara unik untuk setiap peserta ujian.',
    effect: 'Label tampilan tetap A–E secara berurutan; kunci jawaban & penilaian menyesuaikan otomatis.',
    icon: ListChecks,
  },
  {
    key: 'complex_multiple_choice',
    number: 2,
    label: 'Pilihan Ganda Kompleks',
    description: 'Mengacak urutan opsi pernyataan multi-pilih (kotak centang) pada setiap sesi peserta.',
    effect: 'Mencegah peserta menghafal pola huruf kunci benar dari layar peserta lain.',
    icon: CheckSquare,
  },
  {
    key: 'matching',
    number: 3,
    label: 'Menjodohkan',
    description: 'Mengacak urutan daftar pilihan pasangan di kolom kanan untuk setiap peserta.',
    effect: 'Pasangan jawaban kolom kanan tidak sejajar dengan urutan premis kiri.',
    icon: GitCompareArrows,
  },
  {
    key: 'true_false',
    number: 4,
    label: 'Benar / Salah',
    description: 'Mengacak urutan baris pernyataan Benar/Salah untuk setiap peserta ujian.',
    effect: 'Menghilangkan pola jawaban berurutan (misal B-S-B) antar peserta.',
    icon: Scale,
  },
];

function previewDeterministicOrder<T>(items: T[], salt: number): T[] {
  if (items.length <= 1) return [...items];
  const scored = items.map((item, idx) => {
    const code = ((idx + 1) * 37 + salt * 97) % 101;
    return { item, origIdx: idx, score: code };
  });
  scored.sort((a, b) => a.score - b.score);
  if (scored.every((s, idx) => s.origIdx === idx)) {
    const first = scored.shift()!;
    scored.push(first);
  }
  return scored.map((s) => s.item);
}

export function RandomizeAnswersTab({
  overview,
  adminToken,
  initialExamId,
  onRefresh,
}: RandomizeAnswersTabProps) {
  const [selectedExamId, setSelectedExamId] = useState(
    initialExamId || overview.exams[0]?.id || '',
  );
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [savingExamId, setSavingExamId] = useState<string | null>(null);
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [simQuestion, setSimQuestion] = useState<Question | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
    }
  }, [initialExamId]);

  useEffect(() => {
    if (!selectedExamId && overview.exams.length > 0) {
      setSelectedExamId(overview.exams[0].id);
    }
  }, [overview.exams, selectedExamId]);

  const selectedExam: Exam | undefined =
    overview.exams.find((e) => e.id === selectedExamId) ?? overview.exams[0];

  const fetchExamQuestions = async (examId: string) => {
    if (!examId) {
      setQuestions([]);
      return;
    }
    setLoadingQuestions(true);
    try {
      const res = await fetch(`/api/admin/exams/${examId}/questions`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions as Question[]);
      }
    } finally {
      setLoadingQuestions(false);
    }
  };

  useEffect(() => {
    if (selectedExam?.id) {
      void fetchExamQuestions(selectedExam.id);
    }
  }, [selectedExam?.id]);

  const updateExamRandomize = async (
    exam: Exam,
    nextAnswers: RandomizeAnswersConfig,
    nextRandomizeQuestions?: boolean,
  ) => {
    setSavingExamId(exam.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/exams/${exam.id}/randomize-answers`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          randomize_answers: nextAnswers,
          ...(typeof nextRandomizeQuestions === 'boolean'
            ? { randomize_questions: nextRandomizeQuestions }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan pengaturan acak jawaban.' });
        return;
      }
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Pengaturan acak jawaban untuk "${exam.subject_name}" berhasil disimpan.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server saat menyimpan pengaturan.' });
    } finally {
      setSavingExamId(null);
    }
  };

  const updateQuestionOverride = async (q: Question, value: boolean | null) => {
    setSavingQuestionId(q.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/questions/${q.id}/randomize`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ randomize_options: value }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal memperbarui pengecualian soal.' });
        return;
      }
      setQuestions((prev) =>
        prev.map((item) => (item.id === q.id ? { ...item, randomize_options: value } : item)),
      );
      setFeedback({
        type: 'ok',
        text: `Pengaturan acak jawaban Soal #${q.question_number} diperbarui.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingQuestionId(null);
    }
  };

  const currentConfig: RandomizeAnswersConfig =
    selectedExam?.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS;

  const eligibleQuestions = questions.filter((q) => {
    const t = q.question_type ?? 'multiple_choice';
    return (
      t === 'multiple_choice' ||
      t === 'complex_multiple_choice' ||
      t === 'matching' ||
      t === 'true_false'
    );
  });

  const activeCountForExam = (ex: Exam): number => {
    const cfg = ex.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS;
    return TYPE_META.filter((m) => cfg[m.key]).length;
  };

  return (
    <div className="space-y-6">
      {/* Header & Exam Selector */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Shuffle className="w-4 h-4 text-blue-400" />
            <span>Menu Pengaturan Acak Jawaban</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Atur pengacakan urutan jawaban secara terpisah untuk soal Pilihan Ganda, Pilihan Ganda
            Kompleks, Menjodohkan, dan Benar/Salah. Pengacakan dikunci unik per sesi peserta dan
            tidak mengubah keakuratan kunci jawaban.
          </p>
        </div>

        {selectedExam && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingExamId === selectedExam.id}
              onClick={() =>
                void updateExamRandomize(selectedExam, {
                  multiple_choice: true,
                  complex_multiple_choice: true,
                  matching: true,
                  true_false: true,
                })
              }
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              Aktifkan Semua (4 Tipe)
            </button>
            <button
              type="button"
              disabled={savingExamId === selectedExam.id}
              onClick={() =>
                void updateExamRandomize(selectedExam, {
                  multiple_choice: false,
                  complex_multiple_choice: false,
                  matching: false,
                  true_false: false,
                })
              }
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              Nonaktifkan Semua
            </button>
          </div>
        )}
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

      {!selectedExam ? (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
          Belum ada paket ujian yang tersedia. Silakan buat jadwal ujian terlebih dahulu.
        </div>
      ) : (
        <>
          {/* Selected Exam Selector Bar + Question Order Switch */}
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="rand_exam_select" className="text-xs font-medium text-slate-400">
                Paket Ujian:
              </label>
              <select
                id="rand_exam_select"
                value={selectedExam.id}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm font-medium text-white focus:outline-none focus:border-blue-500 min-w-[260px]"
              >
                {overview.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subject_name} ({activeCountForExam(ex)}/4 Tipe Acak)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-300">Acak Urutan Nomor Soal:</span>
              <button
                type="button"
                role="switch"
                aria-checked={selectedExam.randomize_questions}
                disabled={savingExamId === selectedExam.id}
                onClick={() =>
                  void updateExamRandomize(
                    selectedExam,
                    currentConfig,
                    !selectedExam.randomize_questions,
                  )
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-md border transition-colors ${
                  selectedExam.randomize_questions
                    ? 'bg-blue-600 border-blue-400'
                    : 'bg-slate-900 border-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded bg-white transition-transform ${
                    selectedExam.randomize_questions ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
              <span className="font-mono text-xs text-slate-300 w-12">
                {selectedExam.randomize_questions ? 'Aktif' : 'Urut'}
              </span>
            </div>
          </div>

          {/* 4-Card Interactive Answer Randomization Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TYPE_META.map((item) => {
              const Icon = item.icon;
              const enabled = Boolean(currentConfig[item.key]);
              const count = selectedExam.question_type_counts?.[item.key] ?? 0;
              const busy = savingExamId === selectedExam.id;

              return (
                <div
                  key={item.key}
                  className={`rounded-xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                    enabled
                      ? 'bg-[#111827] border-blue-500/60'
                      : 'bg-[#111827] border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                          enabled
                            ? 'bg-blue-600/15 border-blue-500/50 text-blue-400'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-slate-500">
                            0{item.number}
                          </span>
                          <h3 className="font-display text-sm font-bold text-white">
                            {item.label}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Acak jawaban ${item.label}`}
                      disabled={busy}
                      onClick={() =>
                        void updateExamRandomize(selectedExam, {
                          ...currentConfig,
                          [item.key]: !enabled,
                        })
                      }
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                        enabled
                          ? 'bg-blue-600 border-blue-400'
                          : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded bg-white transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">{item.effect}</span>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span className="text-slate-400">{count} butir</span>
                      <span className={enabled ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                        {enabled ? 'ACAK AKTIF' : 'URUT ASLI'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* All Exams Matrix Summary */}
          <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  Ringkasan Acak Jawaban Seluruh Paket Ujian
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Klik langsung status pada tabel untuk mengaktifkan atau menonaktifkan acak jawaban per mata pelajaran.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4 text-center">1. Pilihan Ganda</th>
                    <th className="py-3 px-4 text-center">2. PG Kompleks</th>
                    <th className="py-3 px-4 text-center">3. Menjodohkan</th>
                    <th className="py-3 px-4 text-center">4. Benar / Salah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {overview.exams.map((ex) => {
                    const cfg = ex.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS;
                    const isSelected = ex.id === selectedExam.id;
                    return (
                      <tr
                        key={ex.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-blue-950/20' : 'hover:bg-slate-900/50'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedExamId(ex.id)}
                            className="text-left group"
                          >
                            <p className="font-semibold text-white group-hover:text-blue-300">
                              {ex.subject_name}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {ex.question_count ?? 0} butir soal
                            </p>
                          </button>
                        </td>
                        {TYPE_META.map((m) => {
                          const on = Boolean(cfg[m.key]);
                          return (
                            <td key={m.key} className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                disabled={savingExamId === ex.id}
                                onClick={() =>
                                  void updateExamRandomize(ex, { ...cfg, [m.key]: !on })
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-medium transition-colors whitespace-nowrap ${
                                  on
                                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300 hover:bg-emerald-950'
                                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <Shuffle className="w-3 h-3" />
                                <span>{on ? 'Acak' : 'Urut'}</span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Per-Question Override Table */}
          <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  Pengecualian Per Butir Soal — {selectedExam.subject_name}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Kunci urutan soal tertentu (misal soal dengan opsi &ldquo;Semua jawaban benar&rdquo;) agar tidak ikut teracak, atau paksa acak pada butir pilihan.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {eligibleQuestions.length} butir mendukung acak jawaban
              </span>
            </div>

            {loadingQuestions ? (
              <div className="p-8 text-center text-xs text-slate-400">Memuat daftar soal...</div>
            ) : eligibleQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Belum ada butir soal Pilihan Ganda, PG Kompleks, Menjodohkan, atau Benar/Salah pada ujian ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {eligibleQuestions.map((q) => {
                  const qt = (q.question_type ?? 'multiple_choice') as RandomizableQuestionType;
                  const examDefault = Boolean(currentConfig[qt]);
                  const effective =
                    typeof q.randomize_options === 'boolean' ? q.randomize_options : examDefault;
                  const modeValue =
                    q.randomize_options === true
                      ? 'always'
                      : q.randomize_options === false
                        ? 'never'
                        : 'inherit';

                  return (
                    <div
                      key={q.id}
                      className="p-4 px-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-900/40"
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-blue-400 tabular-nums">
                            Soal #{q.question_number}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="font-medium text-slate-200">
                            {QUESTION_TYPE_LABELS[qt]}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono ${
                              effective ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            {effective ? (
                              <>
                                <Shuffle className="w-3 h-3" /> Efektif: Diacak
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" /> Efektif: Urut Tetap
                              </>
                            )}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300 line-clamp-2">
                          <MathRenderer content={q.question_text} />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Mode acak Soal ${q.question_number}`}
                          disabled={savingQuestionId === q.id}
                          value={modeValue}
                          onChange={(e) => {
                            const v = e.target.value;
                            const next = v === 'always' ? true : v === 'never' ? false : null;
                            void updateQuestionOverride(q, next);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                        >
                          <option value="inherit">
                            Ikuti Ujian ({examDefault ? 'Acak' : 'Urut'})
                          </option>
                          <option value="always">Selalu Acak</option>
                          <option value="never">Jangan Acak (Urut Tetap)</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setSimQuestion(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Simulasi</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Simulation Preview Modal */}
      {simQuestion && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setSimQuestion(null)}
        >
          <div
            className="max-w-3xl w-full max-h-[85vh] overflow-y-auto bg-[#111827] border border-slate-700 rounded-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  <span>
                    Simulasi Tampilan Acak — Soal #{simQuestion.question_number} (
                    {QUESTION_TYPE_LABELS[simQuestion.question_type ?? 'multiple_choice']})
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Perbandingan urutan jawaban yang dilihat Peserta A dan Peserta B saat acak aktif.
                  Kunci jawaban tetap dinilai akurat terhadap konten aslinya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimQuestion(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: 'Tampilan Peserta A', salt: 11 },
                { label: 'Tampilan Peserta B', salt: 29 },
              ].map((sim) => {
                const qt = simQuestion.question_type ?? 'multiple_choice';
                return (
                  <div
                    key={sim.label}
                    className="bg-[#0B1120] border border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-blue-400 font-mono">{sim.label}</p>

                    {(qt === 'multiple_choice' || qt === 'complex_multiple_choice') && (() => {
                      const populated = OPTION_KEYS.filter((k) => {
                        const txt = simQuestion[
                          `option_${k.toLowerCase()}` as keyof Question
                        ] as string;
                        return Boolean(txt && txt.trim());
                      });
                      const shuffled = previewDeterministicOrder(populated, sim.salt);
                      return (
                        <div className="space-y-2">
                          {shuffled.map((canonKey, idx) => {
                            const txt = simQuestion[
                              `option_${canonKey.toLowerCase()}` as keyof Question
                            ] as string;
                            const isCorrect =
                              qt === 'complex_multiple_choice'
                                ? (simQuestion.correct_answers ?? []).includes(canonKey)
                                : simQuestion.correct_answer === canonKey;
                            return (
                              <div
                                key={canonKey}
                                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                                  isCorrect
                                    ? 'bg-emerald-950/35 border-emerald-700/60 text-emerald-100'
                                    : 'bg-[#111827] border-slate-800 text-slate-300'
                                }`}
                              >
                                <span className="font-mono font-bold text-white">
                                  {OPTION_KEYS[idx]}.
                                </span>
                                <div className="flex-1 min-w-0">
                                  <MathRenderer content={txt} />
                                </div>
                                {isCorrect && (
                                  <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                                    Kunci
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {qt === 'matching' && (() => {
                      const pairs = simQuestion.matching_pairs ?? [];
                      const rightList = Array.from(new Set(pairs.map((p) => p.right_text)));
                      const shuffledRight = previewDeterministicOrder(rightList, sim.salt);
                      return (
                        <div className="space-y-2 text-xs">
                          <p className="text-[11px] text-slate-400">Urutan Pilihan Kolom Kanan:</p>
                          {shuffledRight.map((r, idx) => (
                            <div
                              key={`${idx}-${r}`}
                              className="p-2.5 rounded-lg bg-[#111827] border border-slate-800 flex items-center gap-2 text-slate-200"
                            >
                              <span className="font-mono font-bold text-blue-300">
                                {String.fromCharCode(65 + idx)}.
                              </span>
                              <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                              <MathRenderer content={r} className="inline" />
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {qt === 'true_false' && (() => {
                      const stmts = simQuestion.true_false_statements ?? [];
                      const shuffledStmts = previewDeterministicOrder(stmts, sim.salt);
                      return (
                        <div className="space-y-2 text-xs">
                          {shuffledStmts.map((st, idx) => (
                            <div
                              key={st.id}
                              className="p-2.5 rounded-lg bg-[#111827] border border-slate-800 flex items-center justify-between gap-2"
                            >
                              <span className="text-slate-200 flex-1">
                                {idx + 1}. <MathRenderer content={st.text} className="inline" />
                              </span>
                              <span
                                className={`font-mono font-semibold shrink-0 ${
                                  st.is_true ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {st.is_true ? 'Benar' : 'Salah'}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
