import { useEffect, useState, type FormEvent } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  Upload,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Check,
  CheckSquare,
  Square,
  ArrowRight,
  Shuffle,
  Volume2,
  VolumeX,
  BellRing,
  GraduationCap,
} from 'lucide-react';
import {
  CLASS_LEVEL_PRESETS,
  QUESTION_TYPE_LABELS,
  type AdminOverviewResponse,
  type MatchingPair,
  type OptionKey,
  type Question,
  type QuestionType,
  type TrueFalseStatement,
} from '../../types/cbt';
import { KATEX_SNIPPETS } from '../../lib/katex-utils';
import { playCheatAlertSound } from '../../lib/cheat-audio';
import { MathRenderer } from '../cbt/MathRenderer';
import { SafeImage } from '../cbt/SafeImage';
import { ClassPickerModal } from './ClassPickerModal';

interface QuestionsTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  initialExamId?: string;
  onRefresh: () => Promise<void>;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

const QUESTION_TYPES: QuestionType[] = [
  'multiple_choice',
  'complex_multiple_choice',
  'matching',
  'true_false',
  'short_answer',
  'essay',
];

interface QuestionFormState {
  question_number: string;
  question_type: QuestionType;
  class_level: string;
  score_weight: string;
  question_text: string;
  image_url: string | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  option_a_image: string | null;
  option_b_image: string | null;
  option_c_image: string | null;
  option_d_image: string | null;
  option_e_image: string | null;
  correct_answer: OptionKey;
  correct_answers: OptionKey[];
  matching_pairs: MatchingPair[];
  true_false_statements: TrueFalseStatement[];
  accepted_answers_text: string;
  essay_rubric: string;
  essay_keywords_text: string;
  randomize_options: boolean | null;
}

function emptyForm(nextNumber: number, defaultClassLevel = ''): QuestionFormState {
  return {
    question_number: String(nextNumber),
    question_type: 'multiple_choice',
    class_level: defaultClassLevel,
    score_weight: '10',
    question_text: '',
    image_url: null,
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    option_e: '',
    option_a_image: null,
    option_b_image: null,
    option_c_image: null,
    option_d_image: null,
    option_e_image: null,
    correct_answer: 'A',
    correct_answers: ['A', 'B'],
    matching_pairs: [
      { id: 'mp-1', left_text: '', right_text: '' },
      { id: 'mp-2', left_text: '', right_text: '' },
      { id: 'mp-3', left_text: '', right_text: '' },
    ],
    true_false_statements: [
      { id: 'tf-1', text: '', is_true: true },
      { id: 'tf-2', text: '', is_true: false },
    ],
    accepted_answers_text: '',
    essay_rubric: '',
    essay_keywords_text: '',
    randomize_options: null,
  };
}

export function QuestionsTab({
  overview,
  adminToken,
  initialExamId,
  onRefresh,
}: QuestionsTabProps) {
  const [selectedExamId, setSelectedExamId] = useState(
    initialExamId || overview.exams[0]?.id || '',
  );
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'ALL'>('ALL');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<QuestionFormState>(() => emptyForm(1));
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Pilih Kelas sub-menu state (terintegrasi Bank Soal & Kartu Ujian)
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [selectedClassLevel, setSelectedClassLevel] = useState<string>(
    overview.institution.selected_class_level ?? '',
  );
  const [filterBySelectedClass, setFilterBySelectedClass] = useState(false);
  const [savingClass, setSavingClass] = useState(false);

  // Audio Kecurangan (On / Off) & Volume sub-menu state
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(
    overview.institution.cheat_audio_enabled ?? true,
  );
  const [audioVolume, setAudioVolume] = useState<number>(
    overview.institution.cheat_audio_volume ?? 80,
  );
  const [savingAudio, setSavingAudio] = useState(false);

  useEffect(() => {
    setAudioEnabled(overview.institution.cheat_audio_enabled ?? true);
    setAudioVolume(overview.institution.cheat_audio_volume ?? 80);
  }, [overview.institution.cheat_audio_enabled, overview.institution.cheat_audio_volume]);

  useEffect(() => {
    const synced = overview.institution.selected_class_level ?? '';
    setSelectedClassLevel(synced);
    if (!synced) setFilterBySelectedClass(false);
  }, [overview.institution.selected_class_level]);

  const handleSelectClassLevel = async (nextClass: string) => {
    setSavingClass(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/class-level', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ selected_class_level: nextClass }),
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan pilihan kelas.' });
        return;
      }
      setSelectedClassLevel(nextClass);
      if (!nextClass) {
        setFilterBySelectedClass(false);
      }
      if (editorOpen && !editingId) {
        setForm((prev) => ({ ...prev, class_level: nextClass }));
      }
      setClassModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: nextClass
          ? `Kelas aktif diatur ke "${nextClass}" — terintegrasi dengan Pembuatan Soal dan Kartu Ujian.`
          : 'Pilihan kelas direset ke Semua Kelas.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingClass(false);
    }
  };

  const saveAudioSettings = async (nextEnabled: boolean, nextVolume: number) => {
    const clampedVol = Math.max(0, Math.min(100, Math.round(nextVolume)));
    setAudioEnabled(nextEnabled);
    setAudioVolume(clampedVol);
    setSavingAudio(true);
    try {
      const res = await fetch('/api/admin/audio-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          cheat_audio_enabled: nextEnabled,
          cheat_audio_volume: clampedVol,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan pengaturan audio kecurangan.' });
        return;
      }
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Audio Kecurangan ${nextEnabled ? `diaktifkan (Volume ${clampedVol}%)` : 'dinonaktifkan'}.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingAudio(false);
    }
  };

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
    }
  }, [initialExamId]);

  const fetchQuestions = async (examId: string) => {
    if (!examId) {
      setQuestions([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/exams/${examId}/questions`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions as Question[]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchQuestions(selectedExamId);
  }, [selectedExamId]);

  const openNewEditor = (presetType?: QuestionType) => {
    const nextNum =
      questions.length > 0 ? Math.max(...questions.map((q) => q.question_number)) + 1 : 1;
    setEditingId(null);
    const fresh = emptyForm(nextNum, selectedClassLevel);
    if (presetType) fresh.question_type = presetType;
    setForm(fresh);
    setEditorOpen(true);
    setFeedback(null);
  };

  const openEditEditor = (q: Question) => {
    setEditingId(q.id);
    setForm({
      question_number: String(q.question_number),
      question_type: q.question_type ?? 'multiple_choice',
      class_level: q.class_level ?? '',
      score_weight: String(q.score_weight),
      question_text: q.question_text,
      image_url: q.image_url,
      option_a: q.option_a ?? '',
      option_b: q.option_b ?? '',
      option_c: q.option_c ?? '',
      option_d: q.option_d ?? '',
      option_e: q.option_e ?? '',
      option_a_image: q.option_a_image,
      option_b_image: q.option_b_image,
      option_c_image: q.option_c_image,
      option_d_image: q.option_d_image,
      option_e_image: q.option_e_image,
      correct_answer: q.correct_answer ?? 'A',
      correct_answers:
        q.correct_answers && q.correct_answers.length > 0
          ? q.correct_answers
          : [q.correct_answer ?? 'A'],
      matching_pairs:
        q.matching_pairs && q.matching_pairs.length > 0
          ? q.matching_pairs
          : [
              { id: 'mp-1', left_text: '', right_text: '' },
              { id: 'mp-2', left_text: '', right_text: '' },
            ],
      true_false_statements:
        q.true_false_statements && q.true_false_statements.length > 0
          ? q.true_false_statements
          : [{ id: 'tf-1', text: '', is_true: true }],
      accepted_answers_text: (q.accepted_answers ?? []).join('\n'),
      essay_rubric: q.essay_rubric ?? '',
      essay_keywords_text: (q.essay_keywords ?? []).join(', '),
      randomize_options: typeof q.randomize_options === 'boolean' ? q.randomize_options : null,
    });
    setEditorOpen(true);
    setFeedback(null);
  };

  const handleUploadImage = async (
    file: File,
    field:
      | 'image_url'
      | 'option_a_image'
      | 'option_b_image'
      | 'option_c_image'
      | 'option_d_image'
      | 'option_e_image',
  ) => {
    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal mengunggah gambar.' });
        return;
      }
      setForm((prev) => ({ ...prev, [field]: data.url as string }));
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat mengunggah gambar.' });
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedExamId) return;
    setSaving(true);
    setFeedback(null);

    const acceptedAnswers = form.accepted_answers_text
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const essayKeywords = form.essay_keywords_text
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const cleanPairs = form.matching_pairs
      .map((p, idx) => ({
        id: p.id || `mp-${idx + 1}`,
        left_text: p.left_text.trim(),
        right_text: p.right_text.trim(),
      }))
      .filter((p) => p.left_text.length > 0 && p.right_text.length > 0);

    const cleanStatements = form.true_false_statements
      .map((st, idx) => ({
        id: st.id || `tf-${idx + 1}`,
        text: st.text.trim(),
        is_true: st.is_true,
      }))
      .filter((st) => st.text.length > 0);

    try {
      const url = editingId
        ? `/api/admin/questions/${editingId}`
        : `/api/admin/exams/${selectedExamId}/questions`;
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          question_number: Number(form.question_number) || 1,
          question_type: form.question_type,
          class_level: form.class_level.trim(),
          score_weight: Number(form.score_weight) || 10,
          question_text: form.question_text,
          image_url: form.image_url,
          option_a: form.option_a,
          option_b: form.option_b,
          option_c: form.option_c,
          option_d: form.option_d,
          option_e: form.option_e,
          option_a_image: form.option_a_image,
          option_b_image: form.option_b_image,
          option_c_image: form.option_c_image,
          option_d_image: form.option_d_image,
          option_e_image: form.option_e_image,
          correct_answer: form.correct_answer,
          correct_answers:
            form.question_type === 'complex_multiple_choice' ? form.correct_answers : undefined,
          matching_pairs: form.question_type === 'matching' ? cleanPairs : undefined,
          true_false_statements:
            form.question_type === 'true_false' ? cleanStatements : undefined,
          accepted_answers: form.question_type === 'short_answer' ? acceptedAnswers : undefined,
          essay_rubric: form.question_type === 'essay' ? form.essay_rubric : undefined,
          essay_keywords: form.question_type === 'essay' ? essayKeywords : undefined,
          randomize_options:
            form.question_type === 'multiple_choice' ||
            form.question_type === 'complex_multiple_choice' ||
            form.question_type === 'matching' ||
            form.question_type === 'true_false'
              ? form.randomize_options
              : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan soal.' });
        return;
      }
      setEditorOpen(false);
      await fetchQuestions(selectedExamId);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: editingId ? 'Butir soal berhasil diperbarui.' : 'Butir soal baru berhasil ditambahkan.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (q: Question) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/questions/${q.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) return;
      await fetchQuestions(selectedExamId);
      await onRefresh();
      setFeedback({ type: 'ok', text: `Soal nomor ${q.question_number} telah dihapus.` });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal menghapus soal.' });
    }
  };

  const insertSnippet = (snippet: string) => {
    setForm((prev) => ({
      ...prev,
      question_text: prev.question_text ? `${prev.question_text} ${snippet}` : snippet,
    }));
  };

  const toggleCorrectComplexKey = (key: OptionKey) => {
    setForm((prev) => {
      const exists = prev.correct_answers.includes(key);
      const next = exists
        ? prev.correct_answers.filter((k) => k !== key)
        : ([...prev.correct_answers, key] as OptionKey[]);
      return { ...prev, correct_answers: next };
    });
  };

  const visibleQuestions = questions.filter((q) => {
    if (typeFilter !== 'ALL' && (q.question_type ?? 'multiple_choice') !== typeFilter) {
      return false;
    }
    if (filterBySelectedClass && selectedClassLevel) {
      return (q.class_level ?? '').trim().toLowerCase() === selectedClassLevel.trim().toLowerCase();
    }
    return true;
  });

  const isChoiceType =
    form.question_type === 'multiple_choice' ||
    form.question_type === 'complex_multiple_choice';

  const getKeySummaryText = (q: Question): string => {
    const t = q.question_type ?? 'multiple_choice';
    switch (t) {
      case 'multiple_choice':
        return `Kunci: ${q.correct_answer}`;
      case 'complex_multiple_choice':
        return `Kunci: ${(q.correct_answers ?? [q.correct_answer]).join(', ')}`;
      case 'matching':
        return `${q.matching_pairs?.length ?? 0} pasangan`;
      case 'true_false':
        return `${q.true_false_statements?.length ?? 0} pernyataan`;
      case 'short_answer':
        return `Kunci: ${(q.accepted_answers ?? []).slice(0, 2).join(' / ') || '-'}`;
      case 'essay':
        return q.essay_keywords && q.essay_keywords.length > 0
          ? `${q.essay_keywords.length} kata kunci + koreksi manual`
          : 'Koreksi manual proktor';
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Subject Selector, Audio Kecurangan Sub-Menu & Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <label htmlFor="bank_exam_select" className="text-xs font-medium text-slate-400">
            Mata Pelajaran:
          </label>
          <select
            id="bank_exam_select"
            value={selectedExamId}
            onChange={(e) => {
              setSelectedExamId(e.target.value);
              setEditorOpen(false);
            }}
            className="px-3.5 py-2.5 rounded-lg bg-[#111827] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500 min-w-[260px]"
          >
            {overview.exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.subject_name} ({ex.question_count ?? 0} Soal)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sub Menu "Pilih Kelas" di sebelah kiri "Audio Kecurangan" */}
          <button
            type="button"
            onClick={() => setClassModalOpen(true)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedClassLevel
                ? 'bg-blue-600/15 hover:bg-blue-600/25 border-blue-500 text-blue-200'
                : 'bg-[#111827] hover:bg-slate-800 border-slate-700 text-slate-100'
            }`}
          >
            <GraduationCap className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Pilih Kelas</span>
            <span className="font-mono text-[11px] pl-1.5 border-l border-slate-700 text-blue-300">
              {selectedClassLevel || 'Semua'}
            </span>
          </button>

          {/* Sub Menu "Audio Kecurangan (On / Off) / Atur Volume" di sebelah kiri "Tambah Butir Soal" */}
          <button
            type="button"
            onClick={() => setAudioMenuOpen((prev) => !prev)}
            aria-expanded={audioMenuOpen}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              audioMenuOpen
                ? 'bg-slate-800 border-blue-500 text-white'
                : audioEnabled
                  ? 'bg-[#111827] hover:bg-slate-800 border-slate-700 text-slate-100'
                  : 'bg-[#111827] hover:bg-slate-800 border-slate-800 text-slate-400'
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>Audio Kecurangan (On / Off) / Atur Volume</span>
            <span
              className={`font-mono text-[11px] tabular-nums pl-1.5 border-l border-slate-700 ${
                audioEnabled ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {audioEnabled ? `ON · ${audioVolume}%` : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openNewEditor(typeFilter !== 'ALL' ? typeFilter : undefined)}
            disabled={!selectedExamId}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Butir Soal
          </button>
        </div>
      </div>

      {/* Expandable Audio Kecurangan Control Panel */}
      {audioMenuOpen && (
        <section className="bg-[#111827] border border-blue-500/40 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-red-400" />
              )}
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  Pengaturan Audio Peringatan Kecurangan
                </h3>
                <p className="text-xs text-slate-400">
                  Bunyikan sirine peringatan otomatis saat peserta pindah tab, keluar layar penuh, atau memicu pintasan terlarang.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={audioEnabled}
                disabled={savingAudio}
                onClick={() => void saveAudioSettings(!audioEnabled, audioVolume)}
                className={`relative inline-flex h-7 w-12 items-center rounded-md border transition-colors ${
                  audioEnabled
                    ? 'bg-emerald-600 border-emerald-400'
                    : 'bg-slate-900 border-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded bg-white transition-transform ${
                    audioEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
              <span
                className={`font-mono text-xs font-bold w-10 ${
                  audioEnabled ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {audioEnabled ? 'ON' : 'OFF'}
              </span>
              <button
                type="button"
                onClick={() => setAudioMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Tutup panel audio"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cheat_volume_slider" className="font-medium text-slate-300">
                  Atur Volume Alarm Kecurangan
                </label>
                <span className="font-mono font-bold text-blue-300 tabular-nums">
                  {audioVolume}%
                </span>
              </div>
              <input
                id="cheat_volume_slider"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={!audioEnabled || savingAudio}
                value={audioVolume}
                onChange={(e) => setAudioVolume(Number(e.target.value))}
                onMouseUp={() => void saveAudioSettings(audioEnabled, audioVolume)}
                onTouchEnd={() => void saveAudioSettings(audioEnabled, audioVolume)}
                onKeyUp={() => void saveAudioSettings(audioEnabled, audioVolume)}
                className="w-full accent-blue-500 cursor-pointer disabled:opacity-40"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {[25, 50, 75, 100].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={!audioEnabled || savingAudio}
                    onClick={() => void saveAudioSettings(audioEnabled, v)}
                    className={`px-2.5 py-1 rounded-md border font-mono text-[11px] tabular-nums transition-colors disabled:opacity-40 ${
                      audioVolume === v
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300 font-semibold'
                        : 'bg-[#0B1120] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!audioEnabled || audioVolume <= 0}
                onClick={() => playCheatAlertSound(audioVolume, 'warning')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-600/60 disabled:opacity-40 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Tes Suara Alarm</span>
              </button>
              <button
                type="button"
                disabled={savingAudio}
                onClick={() => void saveAudioSettings(audioEnabled, audioVolume)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingAudio ? 'Menyimpan...' : 'Simpan Volume'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Question Type & Active Class Interactive Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-1 bg-[#111827] border border-slate-800 rounded-lg">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              typeFilter === 'ALL'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua ({questions.length})
          </button>
          {QUESTION_TYPES.map((t) => {
            const count = questions.filter((q) => (q.question_type ?? 'multiple_choice') === t).length;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === t
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {QUESTION_TYPE_LABELS[t]} ({count})
              </button>
            );
          })}
        </div>

        {selectedClassLevel && (
          <div className="flex items-center gap-1.5 pr-1">
            <button
              type="button"
              onClick={() => setFilterBySelectedClass((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                filterBySelectedClass
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0B1120] border border-slate-700 text-blue-300 hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span>
                {filterBySelectedClass
                  ? `Filter Aktif: ${selectedClassLevel}`
                  : `Saring Khusus ${selectedClassLevel}`}
              </span>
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

      {/* Split-Pane Question Editor with Live KaTeX Preview */}
      {editorOpen && (
        <section className="bg-[#111827] border border-blue-500/40 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                {editingId ? 'Edit Butir Soal' : 'Buat Butir Soal Baru (6 Tipe Soal & KaTeX)'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Gunakan <span className="font-mono text-slate-200">$rumus$</span> untuk inline atau{' '}
                <span className="font-mono text-slate-200">$$rumus$$</span> untuk blok formula.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: Form Inputs */}
            <form onSubmit={handleSave} className="xl:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Jenis Soal
                  </label>
                  <select
                    value={form.question_type}
                    onChange={(e) =>
                      setForm({ ...form, question_type: e.target.value as QuestionType })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-blue-600/70 text-sm font-medium text-white focus:outline-none focus:border-blue-400"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Nomor Urut
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.question_number}
                    onChange={(e) => setForm({ ...form, question_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Bobot Soal
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.score_weight}
                    onChange={(e) => setForm({ ...form, score_weight: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Integrated Kelas Soal Field */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Target Kelas Soal (Terintegrasi Pilih Kelas)
                  </label>
                  <select
                    value={
                      !form.class_level
                        ? ''
                        : CLASS_LEVEL_PRESETS.includes(form.class_level)
                          ? form.class_level
                          : '__OTHER__'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__OTHER__') {
                        setForm({
                          ...form,
                          class_level: CLASS_LEVEL_PRESETS.includes(form.class_level)
                            ? ''
                            : form.class_level || 'Kelas Khusus',
                        });
                      } else {
                        setForm({ ...form, class_level: val });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Semua Kelas / Umum</option>
                    {CLASS_LEVEL_PRESETS.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                    <option value="__OTHER__">Pilihan lainnya...</option>
                  </select>
                </div>
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Label Kelas Khusus (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.class_level}
                    onChange={(e) => setForm({ ...form, class_level: e.target.value })}
                    placeholder="Pilih dari dropdown atau ketik kelas lainnya..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {(form.question_type === 'multiple_choice' ||
                form.question_type === 'complex_multiple_choice' ||
                form.question_type === 'matching' ||
                form.question_type === 'true_false') && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-800">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Shuffle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>Acak Jawaban untuk Butir Ini:</span>
                  </div>
                  <select
                    value={
                      form.randomize_options === true
                        ? 'always'
                        : form.randomize_options === false
                          ? 'never'
                          : 'inherit'
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm({
                        ...form,
                        randomize_options: v === 'always' ? true : v === 'never' ? false : null,
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="inherit">Ikuti Pengaturan Ujian</option>
                    <option value="always">Selalu Acak</option>
                    <option value="never">Jangan Acak (Urut Tetap)</option>
                  </select>
                </div>
              )}

              {/* KaTeX Quick-Insert Toolbar */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Wacana &amp; Pertanyaan (Mendukung LaTeX/KaTeX)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {KATEX_SNIPPETS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      title={s.title}
                      onClick={() => insertSnippet(s.snippet)}
                      className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-300 transition-colors"
                    >
                      + {s.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={4}
                  required
                  value={form.question_text}
                  onChange={(e) => setForm({ ...form, question_text: e.target.value })}
                  placeholder="Tulis wacana atau instruksi soal di sini..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Stimulus Image Upload */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingField === 'image_url'
                      ? 'Mengunggah...'
                      : form.image_url
                        ? 'Ganti Gambar Stimulus'
                        : 'Unggah Gambar Stimulus'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadImage(f, 'image_url');
                    }}
                  />
                </label>
                {form.image_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, image_url: null })}
                    className="text-xs text-red-400 hover:text-red-300"
                  >
                    Hapus Gambar
                  </button>
                )}
              </div>

              {/* === EDITOR BODY: PILIHAN GANDA & PG KOMPLEKS === */}
              {isChoiceType && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-200">
                      Opsi Jawaban A–E (Klik huruf untuk menandai kunci jawaban benar)
                    </p>
                    <span className="font-mono text-xs text-emerald-400">
                      {form.question_type === 'multiple_choice'
                        ? `Kunci: ${form.correct_answer}`
                        : `Multi-Kunci: ${form.correct_answers.join(', ') || '-'}`}
                    </span>
                  </div>
                  {OPTION_KEYS.map((key) => {
                    const textKey = `option_${key.toLowerCase()}` as
                      | 'option_a'
                      | 'option_b'
                      | 'option_c'
                      | 'option_d'
                      | 'option_e';
                    const imgKey = `option_${key.toLowerCase()}_image` as
                      | 'option_a_image'
                      | 'option_b_image'
                      | 'option_c_image'
                      | 'option_d_image'
                      | 'option_e_image';
                    const isKey =
                      form.question_type === 'multiple_choice'
                        ? form.correct_answer === key
                        : form.correct_answers.includes(key);

                    return (
                      <div key={key} className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (form.question_type === 'multiple_choice') {
                              setForm({ ...form, correct_answer: key });
                            } else {
                              toggleCorrectComplexKey(key);
                            }
                          }}
                          title="Tandai sebagai kunci jawaban benar"
                          className={`w-9 h-9 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 border transition-colors ${
                            isKey
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-emerald-500/60'
                          }`}
                        >
                          {key}
                        </button>
                        <div className="flex-1 flex flex-wrap gap-2">
                          <input
                            type="text"
                            required={key === 'A' || key === 'B'}
                            value={form[textKey]}
                            onChange={(e) => setForm({ ...form, [textKey]: e.target.value })}
                            placeholder={`Teks / rumus opsi ${key}${key === 'E' ? ' (opsional)' : ''}`}
                            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                          />
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{form[imgKey] ? 'Ganti' : 'Img'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadImage(f, imgKey);
                              }}
                            />
                          </label>
                          {form[imgKey] && (
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, [imgKey]: null })}
                              className="px-2 py-2 text-xs text-red-400 hover:text-red-300"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* === EDITOR BODY: MENJODOHKAN === */}
              {form.question_type === 'matching' && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-200">
                      Daftar Pasangan Benar (Pengacakan kolom kanan mengikuti Menu Acak Jawaban)
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          matching_pairs: [
                            ...prev.matching_pairs,
                            {
                              id: `mp-${Date.now()}`,
                              left_text: '',
                              right_text: '',
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-blue-300"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Pasangan
                    </button>
                  </div>

                  {form.matching_pairs.map((pair, idx) => (
                    <div key={pair.id} className="grid grid-cols-12 gap-2 items-center">
                      <span className="col-span-1 font-mono text-xs text-slate-400 text-center">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        required
                        value={pair.left_text}
                        onChange={(e) => {
                          const next = [...form.matching_pairs];
                          next[idx] = { ...next[idx], left_text: e.target.value };
                          setForm({ ...form, matching_pairs: next });
                        }}
                        placeholder="Premis kiri (mendukung $LaTeX$)"
                        className="col-span-5 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                      <input
                        type="text"
                        required
                        value={pair.right_text}
                        onChange={(e) => {
                          const next = [...form.matching_pairs];
                          next[idx] = { ...next[idx], right_text: e.target.value };
                          setForm({ ...form, matching_pairs: next });
                        }}
                        placeholder="Pasangan kanan benar"
                        className="col-span-5 px-3 py-2 rounded-lg bg-[#0B1120] border border-emerald-800/70 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={form.matching_pairs.length <= 2}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            matching_pairs: prev.matching_pairs.filter((_, i) => i !== idx),
                          }))
                        }
                        className="col-span-1 p-1.5 text-slate-500 hover:text-red-400 disabled:opacity-30 flex justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* === EDITOR BODY: BENAR / SALAH === */}
              {form.question_type === 'true_false' && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-200">
                      Daftar Pernyataan &amp; Kunci Benar / Salah
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          true_false_statements: [
                            ...prev.true_false_statements,
                            { id: `tf-${Date.now()}`, text: '', is_true: true },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-blue-300"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Pernyataan
                    </button>
                  </div>

                  {form.true_false_statements.map((st, idx) => (
                    <div key={st.id} className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400 w-5 text-center shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        required
                        value={st.text}
                        onChange={(e) => {
                          const next = [...form.true_false_statements];
                          next[idx] = { ...next[idx], text: e.target.value };
                          setForm({ ...form, true_false_statements: next });
                        }}
                        placeholder="Tulis pernyataan (mendukung $LaTeX$)..."
                        className="flex-1 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                      <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...form.true_false_statements];
                            next[idx] = { ...next[idx], is_true: true };
                            setForm({ ...form, true_false_statements: next });
                          }}
                          className={`px-2.5 py-2 text-xs font-semibold transition-colors ${
                            st.is_true
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          Benar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...form.true_false_statements];
                            next[idx] = { ...next[idx], is_true: false };
                            setForm({ ...form, true_false_statements: next });
                          }}
                          className={`px-2.5 py-2 text-xs font-semibold transition-colors ${
                            !st.is_true ? 'bg-red-600 text-white' : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          Salah
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={form.true_false_statements.length <= 1}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            true_false_statements: prev.true_false_statements.filter(
                              (_, i) => i !== idx,
                            ),
                          }))
                        }
                        className="p-1.5 text-slate-500 hover:text-red-400 disabled:opacity-30 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* === EDITOR BODY: ISIAN SINGKAT === */}
              {form.question_type === 'short_answer' && (
                <div className="space-y-2.5 pt-2 border-t border-slate-800">
                  <label className="block text-xs font-semibold text-slate-200">
                    Kunci Jawaban yang Diterima (Pisahkan dengan baris baru atau koma)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={form.accepted_answers_text}
                    onChange={(e) => setForm({ ...form, accepted_answers_text: e.target.value })}
                    placeholder={'Contoh:\n125\n125 cm3\nseratus dua puluh lima'}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-emerald-800/70 text-sm font-mono text-emerald-200 focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-slate-400">
                    Sistem memeriksa jawaban siswa secara otomatis tanpa membedakan huruf besar/kecil.
                  </p>
                </div>
              )}

              {/* === EDITOR BODY: URAIAN / ESAI === */}
              {form.question_type === 'essay' && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                      Rubrik / Pedoman Penskoran (Ditampilkan ke Guru saat Koreksi Manual)
                    </label>
                    <textarea
                      rows={3}
                      value={form.essay_rubric}
                      onChange={(e) => setForm({ ...form, essay_rubric: e.target.value })}
                      placeholder="Tuliskan kriteria pemberian skor penuh dan parsial untuk panduan proktor..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                      Kata Kunci Skor Otomatis Awal (Opsional, pisahkan koma)
                    </label>
                    <input
                      type="text"
                      value={form.essay_keywords_text}
                      onChange={(e) => setForm({ ...form, essay_keywords_text: e.target.value })}
                      placeholder="Contoh: diskriminan, 0, kembar, real"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Soal'}</span>
                </button>
              </div>
            </form>

            {/* Right: Live Student Card Preview */}
            <div className="xl:col-span-5 bg-[#0B1120] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <span className="text-xs font-semibold text-blue-400">
                  Pratinjau · {QUESTION_TYPE_LABELS[form.question_type]}
                </span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  No. {form.question_number || 1}
                  {form.class_level ? ` · ${form.class_level}` : ''} · Bobot {form.score_weight || 10}
                </span>
              </div>

              {form.image_url && (
                <SafeImage
                  src={form.image_url}
                  alt="Pratinjau Stimulus"
                  className="max-h-52 w-full object-contain rounded-lg border border-slate-800 bg-slate-900/70"
                />
              )}

              <div className="text-sm text-slate-100">
                {form.question_text ? (
                  <MathRenderer content={form.question_text} />
                ) : (
                  <p className="text-slate-500 italic">Teks soal akan tampil di sini...</p>
                )}
              </div>

              {isChoiceType && (
                <div className="space-y-2 pt-2">
                  {OPTION_KEYS.map((key) => {
                    const text = form[
                      `option_${key.toLowerCase()}` as keyof QuestionFormState
                    ] as string;
                    const img = form[
                      `option_${key.toLowerCase()}_image` as keyof QuestionFormState
                    ] as string | null;
                    if (!text && !img) return null;
                    const isKey =
                      form.question_type === 'multiple_choice'
                        ? form.correct_answer === key
                        : form.correct_answers.includes(key);
                    return (
                      <div
                        key={key}
                        className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                          isKey
                            ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-100'
                            : 'bg-[#111827] border-slate-800 text-slate-300'
                        }`}
                      >
                        {form.question_type === 'complex_multiple_choice' ? (
                          isKey ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                          )
                        ) : null}
                        <span className="font-mono font-bold shrink-0">{key}.</span>
                        <div className="space-y-1.5 min-w-0">
                          {text && <MathRenderer content={text} />}
                          {img && (
                            <SafeImage
                              src={img}
                              alt={`Opsi ${key}`}
                              className="max-h-24 rounded border border-slate-800 object-contain"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {form.question_type === 'matching' && (
                <div className="space-y-2 pt-2">
                  {form.matching_pairs.map((p, idx) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg bg-[#111827] border border-slate-800 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-200 flex-1 min-w-0">
                        <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                        <MathRenderer content={p.left_text || '...'} className="inline" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span className="text-emerald-300 flex-1 min-w-0 text-right">
                        <MathRenderer content={p.right_text || '...'} className="inline" />
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {form.question_type === 'true_false' && (
                <div className="space-y-2 pt-2">
                  {form.true_false_statements.map((st, idx) => (
                    <div
                      key={st.id}
                      className="p-3 rounded-lg bg-[#111827] border border-slate-800 text-xs flex items-center justify-between gap-3"
                    >
                      <span className="text-slate-200 flex-1">
                        {idx + 1}. <MathRenderer content={st.text || '...'} className="inline" />
                      </span>
                      <span
                        className={`font-semibold shrink-0 ${
                          st.is_true ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {st.is_true ? 'Benar' : 'Salah'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {form.question_type === 'short_answer' && (
                <div className="space-y-2 pt-2">
                  <div className="px-3.5 py-2.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-500 font-mono">
                    [ Kolom input isian singkat siswa ]
                  </div>
                  <p className="text-xs text-emerald-400 font-mono">
                    Kunci diterima:{' '}
                    {form.accepted_answers_text
                      .split(/[\n,]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .join(' | ') || '-'}
                  </p>
                </div>
              )}

              {form.question_type === 'essay' && (
                <div className="space-y-2 pt-2">
                  <div className="px-3.5 py-5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-500">
                    [ Area teks jawaban uraian panjang siswa ]
                  </div>
                  {form.essay_rubric && (
                    <p className="text-xs text-slate-400">
                      <strong className="text-slate-200">Rubrik:</strong> {form.essay_rubric}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Existing Questions List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
            Memuat bank soal...
          </div>
        ) : visibleQuestions.length === 0 ? (
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-400">
              Belum ada butir soal untuk filter ini.
            </p>
            <button
              type="button"
              onClick={() => openNewEditor(typeFilter !== 'ALL' ? typeFilter : undefined)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              Buat Soal Baru
            </button>
          </div>
        ) : (
          visibleQuestions.map((q) => {
            const qt = q.question_type ?? 'multiple_choice';
            return (
              <article
                key={q.id}
                className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-4 justify-between items-start"
              >
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
                    <span className="font-mono font-bold text-blue-400 tabular-nums">
                      Soal #{q.question_number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-200">
                      {QUESTION_TYPE_LABELS[qt]}
                    </span>
                    {q.class_level && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-300 font-medium">{q.class_level}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Bobot {q.score_weight}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-emerald-400">{getKeySummaryText(q)}</span>
                    {typeof q.randomize_options === 'boolean' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-300">
                          {q.randomize_options ? 'Selalu Acak' : 'Urut Tetap'}
                        </span>
                      </>
                    )}
                    {q.image_url && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">Gambar Stimulus</span>
                      </>
                    )}
                  </div>

                  <div className="text-sm text-slate-200 line-clamp-3">
                    <MathRenderer content={q.question_text} />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewQuestion(q)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Pratinjau
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditEditor(q)}
                    className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
                    aria-label="Edit soal"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(q)}
                    className="p-2 rounded-lg hover:bg-red-950/60 text-slate-400 hover:text-red-400"
                    aria-label="Hapus soal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Question Preview Modal */}
      {previewQuestion && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setPreviewQuestion(null)}
        >
          <div
            className="max-w-2xl w-full max-h-[85vh] overflow-y-auto bg-[#111827] border border-slate-700 rounded-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2.5 text-sm">
                <span className="font-mono font-bold text-blue-400">
                  Soal #{previewQuestion.question_number}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs font-semibold text-white">
                  {QUESTION_TYPE_LABELS[previewQuestion.question_type ?? 'multiple_choice']}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs text-emerald-400 font-mono">
                  {getKeySummaryText(previewQuestion)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewQuestion.image_url && (
              <SafeImage
                src={previewQuestion.image_url}
                alt="Gambar Stimulus"
                zoomable
                className="max-h-72 w-full object-contain rounded-lg border border-slate-800 bg-[#0B1120]"
              />
            )}

            <div className="text-base text-slate-100">
              <MathRenderer content={previewQuestion.question_text} />
            </div>

            {((previewQuestion.question_type ?? 'multiple_choice') === 'multiple_choice' ||
              previewQuestion.question_type === 'complex_multiple_choice') && (
              <div className="space-y-2.5">
                {OPTION_KEYS.map((k) => {
                  const txt = previewQuestion[`option_${k.toLowerCase()}` as keyof Question] as string;
                  const img = previewQuestion[
                    `option_${k.toLowerCase()}_image` as keyof Question
                  ] as string | null;
                  if (!txt && !img) return null;
                  const isKey =
                    previewQuestion.question_type === 'complex_multiple_choice'
                      ? (previewQuestion.correct_answers ?? []).includes(k)
                      : previewQuestion.correct_answer === k;
                  return (
                    <div
                      key={k}
                      className={`p-3.5 rounded-lg border text-sm flex items-start gap-3 ${
                        isKey
                          ? 'bg-emerald-950/35 border-emerald-600/70 text-emerald-100'
                          : 'bg-[#0B1120] border-slate-800 text-slate-200'
                      }`}
                    >
                      <span className="font-mono font-bold">{k}.</span>
                      <div className="space-y-2">
                        {txt && <MathRenderer content={txt} />}
                        {img && (
                          <SafeImage
                            src={img}
                            alt={`Opsi ${k}`}
                            className="max-h-32 rounded border border-slate-800 object-contain"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {previewQuestion.question_type === 'matching' && (
              <div className="space-y-2">
                {(previewQuestion.matching_pairs ?? []).map((p, i) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800 text-sm flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-100">
                      {i + 1}. <MathRenderer content={p.left_text} className="inline" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="text-emerald-300 font-medium">
                      <MathRenderer content={p.right_text} className="inline" />
                    </span>
                  </div>
                ))}
              </div>
            )}

            {previewQuestion.question_type === 'true_false' && (
              <div className="space-y-2">
                {(previewQuestion.true_false_statements ?? []).map((st, i) => (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800 text-sm flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-100">
                      {i + 1}. <MathRenderer content={st.text} className="inline" />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                        st.is_true ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {st.is_true ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      {st.is_true ? 'Benar' : 'Salah'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {previewQuestion.question_type === 'short_answer' && (
              <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-700/60 text-sm text-emerald-200">
                <p className="text-xs text-emerald-400 mb-1">Kunci Jawaban yang Diterima:</p>
                <p className="font-mono font-semibold">
                  {(previewQuestion.accepted_answers ?? []).join('  |  ')}
                </p>
              </div>
            )}

            {previewQuestion.question_type === 'essay' && (
              <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-slate-300 space-y-2">
                <p>
                  <strong className="text-white">Rubrik Penilaian:</strong>{' '}
                  {previewQuestion.essay_rubric || 'Belum diisi.'}
                </p>
                {previewQuestion.essay_keywords && previewQuestion.essay_keywords.length > 0 && (
                  <p>
                    <strong className="text-white">Kata Kunci Awal:</strong>{' '}
                    <span className="font-mono text-emerald-300">
                      {previewQuestion.essay_keywords.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Pop-up Pilih Kelas (Kelas 1–12 & Pilihan lainnya) */}
      <ClassPickerModal
        open={classModalOpen}
        currentClass={selectedClassLevel}
        saving={savingClass}
        onClose={() => setClassModalOpen(false)}
        onSelect={handleSelectClassLevel}
      />
    </div>
  );
}
