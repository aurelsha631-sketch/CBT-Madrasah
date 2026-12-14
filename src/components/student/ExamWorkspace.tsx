import { useCallback, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Send,
  WifiOff,
  RefreshCw,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
  CheckSquare,
  Square,
  Check,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import {
  isQuestionAnswered,
  QUESTION_TYPE_LABELS,
  type ExamResult,
  type OptionKey,
  type StudentLoginSuccess,
} from '../../types/cbt';
import { useAntiCheat } from '../../hooks/useAntiCheat';
import { useExamSession } from '../../hooks/useExamSession';
import { AntiCheatGuard } from '../cbt/AntiCheatGuard';
import { CountdownTimer } from '../cbt/CountdownTimer';
import { MathRenderer } from '../cbt/MathRenderer';
import { QuestionNavigator } from '../cbt/QuestionNavigator';
import { SafeImage } from '../cbt/SafeImage';

interface ExamWorkspaceProps {
  sessionData: StudentLoginSuccess;
  onFinished: (result: ExamResult) => void;
  onSessionReset: () => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

export function ExamWorkspace({
  sessionData,
  onFinished,
  onSessionReset,
}: ExamWorkspaceProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeMatchLeftId, setActiveMatchLeftId] = useState<string | null>(null);

  const finalizeExam = useCallback(
    async (forceCheating = false, existingResult?: ExamResult | null) => {
      if (submitting) return;
      if (existingResult) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onFinished(existingResult);
        return;
      }

      setSubmitting(true);
      setSubmitError(null);
      try {
        const res = await fetch('/api/student/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionData.token}`,
          },
          body: JSON.stringify({
            answers: getAllAnswersArrayRef.current(),
            force_cheating: forceCheating,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSubmitError(data.error ?? 'Gagal mengirim jawaban. Periksa koneksi Anda.');
          setSubmitting(false);
          return;
        }
        clearLocalCacheRef.current();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onFinished(data.result as ExamResult);
      } catch {
        setSubmitError(
          'Koneksi terputus saat mengirim jawaban. Jawaban aman di memori lokal, silakan coba kirim lagi saat online.',
        );
        setSubmitting(false);
      }
    },
    [sessionData.token, onFinished, submitting],
  );

  const handleTimeExpired = useCallback(
    (result?: ExamResult) => {
      void finalizeExam(false, result ?? null);
    },
    [finalizeExam],
  );

  const {
    answers,
    remainingSeconds,
    connectionState,
    updateAnswer,
    clearLocalCache,
    getAllAnswersArray,
  } = useExamSession({
    sessionId: sessionData.session.id,
    token: sessionData.token,
    initialRemainingSeconds: sessionData.session.remaining_seconds,
    initialAnswers: sessionData.answers,
    onTimeExpired: handleTimeExpired,
    onSessionReset,
  });

  const getAllAnswersArrayRef = { current: getAllAnswersArray };
  const clearLocalCacheRef = { current: clearLocalCache };

  const handleDisqualified = useCallback(
    (result: ExamResult | null) => {
      void finalizeExam(true, result);
    },
    [finalizeExam],
  );

  const {
    violationsCount,
    violationModal,
    dismissViolationModal,
    fullscreenBlocked,
    requestFullscreen,
    shortcutNotice,
  } = useAntiCheat({
    enabled: !submitting,
    token: sessionData.token,
    initialViolations: sessionData.session.violations_count,
    cheatAudioEnabled: sessionData.institution.cheat_audio_enabled ?? true,
    cheatAudioVolume: sessionData.institution.cheat_audio_volume ?? 80,
    onDisqualified: handleDisqualified,
  });

  const questions = sessionData.questions;
  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const qType = currentQuestion?.question_type ?? 'multiple_choice';

  const answeredCount = questions.filter((q) => isQuestionAnswered(q, answers[q.id])).length;
  const doubtfulCount = questions.filter((q) => Boolean(answers[q.id]?.is_doubtful)).length;
  const unansweredCount = questions.length - answeredCount;

  const getOptionContent = (key: OptionKey) => {
    if (!currentQuestion) return { text: '', image: null as string | null };
    switch (key) {
      case 'A':
        return { text: currentQuestion.option_a, image: currentQuestion.option_a_image };
      case 'B':
        return { text: currentQuestion.option_b, image: currentQuestion.option_b_image };
      case 'C':
        return { text: currentQuestion.option_c, image: currentQuestion.option_c_image };
      case 'D':
        return { text: currentQuestion.option_d, image: currentQuestion.option_d_image };
      case 'E':
        return { text: currentQuestion.option_e, image: currentQuestion.option_e_image };
    }
  };

  const displayedOptionKeys = (
    currentQuestion?.option_order && currentQuestion.option_order.length > 0
      ? currentQuestion.option_order
      : OPTION_KEYS
  ).filter((k) => {
    const opt = getOptionContent(k);
    return Boolean(opt.text.trim() || opt.image);
  });

  const toggleComplexOption = (key: OptionKey) => {
    if (!currentQuestion) return;
    const prevList = currentAnswer?.selected_options ?? [];
    const exists = prevList.includes(key);
    const nextList = exists
      ? prevList.filter((k) => k !== key)
      : ([...prevList, key] as OptionKey[]);
    updateAnswer(currentQuestion.id, { selected_options: nextList });
  };

  const setMatchingChoice = (leftId: string, rightText: string) => {
    if (!currentQuestion) return;
    const prevMap = { ...(currentAnswer?.matching_answers ?? {}) };
    if (!rightText) {
      delete prevMap[leftId];
    } else {
      prevMap[leftId] = rightText;
    }
    updateAnswer(currentQuestion.id, { matching_answers: prevMap });
  };

  const setTrueFalseChoice = (stmtId: string, val: boolean) => {
    if (!currentQuestion) return;
    const prevMap = { ...(currentAnswer?.true_false_answers ?? {}) };
    prevMap[stmtId] = val;
    updateAnswer(currentQuestion.id, { true_false_answers: prevMap });
  };

  const selectIndexSafe = (idx: number) => {
    setActiveMatchLeftId(null);
    setCurrentIndex(idx);
  };

  const essayText = currentAnswer?.text_answer ?? '';
  const essayWordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0;

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col select-none">
      {/* Top Exam Header Bar */}
      <header className="sticky top-0 z-30 bg-[#0F172A] border-b border-slate-800/90 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <SafeImage
            src={sessionData.institution.logo_url}
            alt={sessionData.institution.school_name}
            className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0 hidden sm:block"
            fallbackLabel=""
          />
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
              {sessionData.exam.subject_name}
            </h1>
            <p className="text-xs text-slate-400 truncate">
              {sessionData.participant.full_name} · {sessionData.participant.exam_number} · {questions.length} Soal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {violationsCount > 0 && (
            <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/60 border border-red-700/60 text-xs font-medium text-red-200 whitespace-nowrap">
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
              <span>Pelanggaran: {violationsCount}/2</span>
            </div>
          )}

          <CountdownTimer remainingSeconds={remainingSeconds} />

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Akhiri Ujian</span>
          </button>
        </div>
      </header>

      {/* Offline / Syncing Safety Banner */}
      {connectionState === 'offline' && (
        <div
          role="status"
          className="bg-amber-950/85 border-b border-amber-700/70 px-6 py-2.5 flex items-center justify-center gap-2.5 text-xs font-medium text-amber-100"
        >
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Koneksi Terputus - Jawaban Disimpan di Memori Lokal</span>
        </div>
      )}
      {connectionState === 'syncing' && (
        <div className="bg-blue-950/70 border-b border-blue-800/60 px-6 py-1.5 flex items-center justify-center gap-2 text-xs text-blue-200">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Menyinkronkan jawaban ke server...</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <QuestionNavigator
          questions={questions}
          currentIndex={currentIndex}
          answers={answers}
          onSelectIndex={selectIndexSafe}
        />

        <main className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-8">
            {currentQuestion && (
              <div className="max-w-3xl mx-auto space-y-6">
                {/* Question Header Metadata (Clean unboxed typography) */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/90">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
                    <span className="font-mono font-bold text-blue-400 tabular-nums">
                      Soal {currentIndex + 1} dari {questions.length}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-medium text-slate-200">
                      {QUESTION_TYPE_LABELS[qType]}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      Bobot {currentQuestion.score_weight}
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700/90 hover:border-amber-500/60 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={Boolean(currentAnswer?.is_doubtful)}
                      onChange={(e) =>
                        updateAnswer(currentQuestion.id, { is_doubtful: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                    />
                    <span className="text-xs font-medium text-amber-200 whitespace-nowrap">
                      Ragu-ragu
                    </span>
                  </label>
                </div>

                {/* Stimulus Image */}
                {currentQuestion.image_url && (
                  <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0F172A] p-3">
                    <SafeImage
                      src={currentQuestion.image_url}
                      alt={`Gambar Stimulus Soal ${currentIndex + 1}`}
                      zoomable
                      className="max-h-80 w-full object-contain rounded-lg mx-auto"
                    />
                  </div>
                )}

                {/* Question Prompt Text with KaTeX */}
                <div className="text-base sm:text-[17px] text-slate-100 leading-7">
                  <MathRenderer content={currentQuestion.question_text} />
                </div>

                {/* === TYPE 1: PILIHAN GANDA (Single Choice) === */}
                {qType === 'multiple_choice' && (
                  <div className="space-y-3 pt-2" role="radiogroup" aria-label="Pilihan Jawaban">
                    {displayedOptionKeys.map((canonicalKey, slotIdx) => {
                      const opt = getOptionContent(canonicalKey);
                      const displayLetter = OPTION_KEYS[slotIdx] ?? canonicalKey;
                      const isSelected = currentAnswer?.selected_option === canonicalKey;

                      return (
                        <button
                          key={canonicalKey}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() =>
                            updateAnswer(currentQuestion.id, { selected_option: canonicalKey })
                          }
                          className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                            isSelected
                              ? 'bg-blue-600/15 border-blue-500 text-white'
                              : 'bg-[#111827] border-slate-800 text-slate-200 hover:border-slate-600 hover:bg-slate-900/90'
                          }`}
                        >
                          <span
                            className={`w-8 h-8 rounded-lg font-mono text-sm font-bold flex items-center justify-center shrink-0 border transition-colors ${
                              isSelected
                                ? 'bg-blue-600 border-blue-400 text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            {displayLetter}
                          </span>
                          <div className="flex-1 min-w-0 space-y-2.5 pt-0.5">
                            {opt.text && <MathRenderer content={opt.text} className="text-sm sm:text-base" />}
                            {opt.image && (
                              <SafeImage
                                src={opt.image}
                                alt={`Gambar Opsi ${displayLetter}`}
                                className="max-h-44 rounded-lg border border-slate-800 object-contain"
                              />
                            )}
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0 mt-1" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* === TYPE 2: PILIHAN GANDA KOMPLEKS (Multi-Select Checkboxes) === */}
                {qType === 'complex_multiple_choice' && (
                  <div className="space-y-3 pt-2" role="group" aria-label="Pilihan Ganda Kompleks">
                    <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
                      <span>Pilih satu atau lebih jawaban yang menurut Anda benar.</span>
                      <span className="font-mono tabular-nums text-blue-300">
                        {(currentAnswer?.selected_options ?? []).length} dipilih
                      </span>
                    </div>
                    {displayedOptionKeys.map((canonicalKey, slotIdx) => {
                      const opt = getOptionContent(canonicalKey);
                      const displayLetter = OPTION_KEYS[slotIdx] ?? canonicalKey;
                      const isChecked = (currentAnswer?.selected_options ?? []).includes(canonicalKey);

                      return (
                        <button
                          key={canonicalKey}
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          onClick={() => toggleComplexOption(canonicalKey)}
                          className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                            isChecked
                              ? 'bg-blue-600/15 border-blue-500 text-white'
                              : 'bg-[#111827] border-slate-800 text-slate-200 hover:border-slate-600 hover:bg-slate-900/90'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                            {isChecked ? (
                              <CheckSquare className="w-5 h-5 text-blue-400" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500" />
                            )}
                            <span
                              className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center border ${
                                isChecked
                                  ? 'bg-blue-600 border-blue-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {displayLetter}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0 space-y-2.5 pt-0.5">
                            {opt.text && <MathRenderer content={opt.text} className="text-sm sm:text-base" />}
                            {opt.image && (
                              <SafeImage
                                src={opt.image}
                                alt={`Gambar Opsi ${displayLetter}`}
                                className="max-h-44 rounded-lg border border-slate-800 object-contain"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* === TYPE 3: MENJODOHKAN (Interactive Pairing Board) === */}
                {qType === 'matching' && (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        Klik pernyataan di kolom kiri, lalu pilih pasangannya di kolom kanan.
                      </span>
                      <span className="font-mono tabular-nums text-blue-300">
                        {
                          Object.values(currentAnswer?.matching_answers ?? {}).filter(
                            (v) => v && v.trim().length > 0,
                          ).length
                        }
                        /{currentQuestion.matching_prompts?.length ?? 0} terpasang
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      {/* Left Column: Premises */}
                      <div className="md:col-span-7 space-y-2.5">
                        <p className="text-xs font-semibold text-slate-400">Kolom Premis (Soal)</p>
                        {(currentQuestion.matching_prompts ?? []).map((prompt, pIdx) => {
                          const assigned = currentAnswer?.matching_answers?.[prompt.id] ?? '';
                          const isFocused = activeMatchLeftId === prompt.id;
                          return (
                            <div
                              key={prompt.id}
                              onClick={() => setActiveMatchLeftId(prompt.id)}
                              className={`p-4 rounded-xl border cursor-pointer transition-colors space-y-2.5 ${
                                isFocused
                                  ? 'bg-blue-600/15 border-blue-400'
                                  : assigned
                                    ? 'bg-emerald-950/25 border-emerald-700/60'
                                    : 'bg-[#111827] border-slate-800 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span className="w-7 h-7 rounded-md bg-slate-900 border border-slate-700 font-mono text-xs font-bold text-slate-200 flex items-center justify-center shrink-0">
                                  {pIdx + 1}
                                </span>
                                <div className="flex-1 min-w-0 text-sm text-slate-100">
                                  <MathRenderer content={prompt.left_text} />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  {assigned ? (
                                    <span className="text-emerald-300 font-medium truncate">
                                      <MathRenderer content={assigned} className="inline" />
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">
                                      {isFocused
                                        ? 'Pilih pasangan di kolom kanan...'
                                        : 'Belum dipasangkan'}
                                    </span>
                                  )}
                                </div>
                                {assigned && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMatchingChoice(prompt.id, '');
                                    }}
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-red-300 shrink-0"
                                    title="Hapus pasangan"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Hapus</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Right Column: Shuffled Partner Options */}
                      <div className="md:col-span-5 space-y-2.5">
                        <p className="text-xs font-semibold text-slate-400">
                          Pilihan Pasangan (Klik untuk Memasang)
                        </p>
                        {(currentQuestion.matching_right_options ?? []).map((rightText, rIdx) => {
                          const letter = String.fromCharCode(65 + rIdx);
                          const usedByIndex = (currentQuestion.matching_prompts ?? []).findIndex(
                            (p) => currentAnswer?.matching_answers?.[p.id] === rightText,
                          );
                          const isSelectedForActive =
                            activeMatchLeftId !== null &&
                            currentAnswer?.matching_answers?.[activeMatchLeftId] === rightText;

                          return (
                            <button
                              key={`${rIdx}-${rightText}`}
                              type="button"
                              onClick={() => {
                                const targetId =
                                  activeMatchLeftId ??
                                  (currentQuestion.matching_prompts ?? []).find(
                                    (p) => !currentAnswer?.matching_answers?.[p.id],
                                  )?.id ??
                                  currentQuestion.matching_prompts?.[0]?.id;
                                if (!targetId) return;
                                setMatchingChoice(targetId, rightText);
                                // Auto-advance to next unpaired premise
                                const nextUnpaired = (currentQuestion.matching_prompts ?? []).find(
                                  (p) =>
                                    p.id !== targetId && !currentAnswer?.matching_answers?.[p.id],
                                );
                                setActiveMatchLeftId(nextUnpaired?.id ?? null);
                              }}
                              className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                                isSelectedForActive
                                  ? 'bg-blue-600/20 border-blue-400 text-white'
                                  : usedByIndex >= 0
                                    ? 'bg-slate-900/80 border-emerald-700/50 text-slate-200'
                                    : 'bg-[#111827] border-slate-800 text-slate-200 hover:border-blue-500/60 hover:bg-slate-900'
                              }`}
                            >
                              <span className="w-7 h-7 rounded-md bg-slate-900 border border-slate-700 font-mono text-xs font-bold text-blue-300 flex items-center justify-center shrink-0">
                                {letter}
                              </span>
                              <div className="flex-1 min-w-0 text-sm">
                                <MathRenderer content={rightText} />
                                {usedByIndex >= 0 && (
                                  <p className="text-[11px] font-mono text-emerald-400 mt-1">
                                    Dipasangkan ke #{usedByIndex + 1}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* === TYPE 4: BENAR / SALAH === */}
                {qType === 'true_false' && (
                  <div className="space-y-3 pt-2">
                    <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
                      <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-3 border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                        <div className="col-span-8">Pernyataan</div>
                        <div className="col-span-4 text-center">Pilihan Jawaban</div>
                      </div>
                      <div className="divide-y divide-slate-800/80">
                        {(currentQuestion.true_false_statements ?? []).map((stmt, sIdx) => {
                          const val = currentAnswer?.true_false_answers?.[stmt.id];
                          return (
                            <div
                              key={stmt.id}
                              className="p-4 sm:px-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
                            >
                              <div className="sm:col-span-8 flex items-start gap-3">
                                <span className="font-mono text-xs text-slate-400 mt-1 shrink-0">
                                  {sIdx + 1}.
                                </span>
                                <div className="text-sm text-slate-100">
                                  <MathRenderer content={stmt.text} />
                                </div>
                              </div>
                              <div className="sm:col-span-4 flex items-center justify-end sm:justify-center gap-2">
                                <button
                                  type="button"
                                  aria-pressed={val === true}
                                  onClick={() => setTrueFalseChoice(stmt.id, true)}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                                    val === true
                                      ? 'bg-emerald-600 border-emerald-400 text-white'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-500/60'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Benar
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={val === false}
                                  onClick={() => setTrueFalseChoice(stmt.id, false)}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                                    val === false
                                      ? 'bg-red-600 border-red-400 text-white'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-red-500/60'
                                  }`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Salah
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* === TYPE 5: ISIAN SINGKAT === */}
                {qType === 'short_answer' && (
                  <div className="space-y-3 pt-2">
                    <label
                      htmlFor={`short_input_${currentQuestion.id}`}
                      className="block text-xs font-medium text-slate-300"
                    >
                      Tuliskan jawaban singkat Anda di bawah ini:
                    </label>
                    <input
                      id={`short_input_${currentQuestion.id}`}
                      type="text"
                      value={currentAnswer?.text_answer ?? ''}
                      onChange={(e) =>
                        updateAnswer(currentQuestion.id, { text_answer: e.target.value })
                      }
                      placeholder="Ketik jawaban singkat (angka atau kata kunci)..."
                      autoComplete="off"
                      className="select-text w-full px-4 py-3.5 rounded-xl bg-[#111827] border border-slate-700 text-base text-white placeholder-slate-500 font-mono focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                    />
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Pencocokan otomatis tidak membedakan huruf besar/kecil.</span>
                      <span className="font-mono tabular-nums">
                        {(currentAnswer?.text_answer ?? '').length} karakter
                      </span>
                    </div>
                  </div>
                )}

                {/* === TYPE 6: URAIAN / ESAI === */}
                {qType === 'essay' && (
                  <div className="space-y-3 pt-2">
                    <label
                      htmlFor={`essay_input_${currentQuestion.id}`}
                      className="block text-xs font-medium text-slate-300"
                    >
                      Tuliskan jawaban uraian lengkap beserta langkah penyelesaiannya:
                    </label>
                    <textarea
                      id={`essay_input_${currentQuestion.id}`}
                      rows={7}
                      value={essayText}
                      onChange={(e) =>
                        updateAnswer(currentQuestion.id, { text_answer: e.target.value })
                      }
                      placeholder="Ketik penjelasan dan langkah penyelesaian Anda secara runtut di sini..."
                      className="select-text w-full px-4 py-3.5 rounded-xl bg-[#111827] border border-slate-700 text-sm sm:text-base text-white placeholder-slate-500 leading-relaxed focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>Jawaban tersimpan otomatis ke memori lokal dan server saat Anda mengetik.</span>
                      <span className="font-mono tabular-nums">
                        {essayWordCount} kata · {essayText.length} karakter
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Action Bar */}
          <footer className="sticky bottom-0 z-20 bg-[#0F172A] border-t border-slate-800/90 px-5 sm:px-10 py-3.5 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => selectIndexSafe(Math.max(0, currentIndex - 1))}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <span className="text-xs sm:text-sm font-mono tabular-nums text-slate-400 whitespace-nowrap">
              Soal {currentIndex + 1} dari {questions.length}
            </span>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => selectIndexSafe(Math.min(questions.length - 1, currentIndex + 1))}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>Kirim Jawaban</span>
              </button>
            )}
          </footer>
        </main>
      </div>

      {/* Anti-Cheating Guard Modals */}
      <AntiCheatGuard
        violationModal={violationModal}
        onDismissViolation={dismissViolationModal}
        fullscreenBlocked={fullscreenBlocked}
        onReenterFullscreen={() => void requestFullscreen()}
        shortcutNotice={shortcutNotice}
      />

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => !submitting && setConfirmSubmitOpen(false)}
        >
          <div
            className="max-w-md w-full bg-[#111827] border border-slate-700 rounded-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/40 flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Kirim Jawaban?</h3>
                <p className="text-sm text-slate-300 mt-1">
                  Pastikan semua jawaban sudah diisi. Setelah dikirim, lembar ujian akan terkunci.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-lg bg-[#0B1120] border border-slate-800">
                <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums">
                  {answeredCount}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Dijawab</p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B1120] border border-slate-800">
                <p className="font-mono text-lg font-bold text-slate-200 tabular-nums">
                  {unansweredCount}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Kosong</p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B1120] border border-slate-800">
                <p className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                  {doubtfulCount}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Ragu-ragu</p>
              </div>
            </div>

            {submitError && (
              <p className="text-xs text-red-300 bg-red-950/50 border border-red-800 rounded-lg p-3">
                {submitError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-medium text-slate-300 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void finalizeExam(false)}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
              >
                {submitting ? 'Mengirim...' : 'Kirim Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
