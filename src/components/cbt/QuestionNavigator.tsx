import { useState } from 'react';
import {
  getNavigatorBadge,
  isQuestionAnswered,
  type AnswerPayload,
  type StudentQuestion,
} from '../../types/cbt';

type FilterStatus = 'all' | 'answered' | 'unanswered' | 'doubtful';

interface QuestionNavigatorProps {
  questions: StudentQuestion[];
  currentIndex: number;
  answers: Record<string, AnswerPayload>;
  onSelectIndex: (index: number) => void;
}

export function QuestionNavigator({
  questions,
  currentIndex,
  answers,
  onSelectIndex,
}: QuestionNavigatorProps) {
  const [filter, setFilter] = useState<FilterStatus>('all');

  const counts = questions.reduce(
    (acc, q) => {
      const entry = answers[q.id];
      const hasAnswer = isQuestionAnswered(q, entry);
      const isDoubtful = Boolean(entry?.is_doubtful);
      if (hasAnswer) acc.answered += 1;
      else acc.unanswered += 1;
      if (isDoubtful) acc.doubtful += 1;
      return acc;
    },
    { answered: 0, unanswered: 0, doubtful: 0 },
  );

  const visibleIndices = questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => {
      const entry = answers[q.id];
      const hasAnswer = isQuestionAnswered(q, entry);
      const isDoubtful = Boolean(entry?.is_doubtful);
      if (filter === 'answered') return hasAnswer;
      if (filter === 'unanswered') return !hasAnswer;
      if (filter === 'doubtful') return isDoubtful;
      return true;
    });

  return (
    <aside className="w-full lg:w-72 xl:w-80 shrink-0 bg-[#111827] border-b lg:border-b-0 lg:border-r border-slate-800/90 flex flex-col">
      <div className="p-5 border-b border-slate-800/90">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-100">Navigasi Soal</h2>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {counts.answered}/{questions.length} terjawab
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/70 rounded-lg border border-slate-800/80">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('answered')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'answered'
                ? 'bg-emerald-950/90 text-emerald-200 border border-emerald-700/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sudah Dijawab ({counts.answered})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unanswered')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'unanswered'
                ? 'bg-slate-800 text-slate-100 border border-slate-600/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Belum Dijawab ({counts.unanswered})
          </button>
          <button
            type="button"
            onClick={() => setFilter('doubtful')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'doubtful'
                ? 'bg-amber-950/90 text-amber-200 border border-amber-600/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Ragu-ragu ({counts.doubtful})
          </button>
        </div>
      </div>

      <div className="p-5 flex-1 overflow-y-auto">
        {visibleIndices.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            Tidak ada soal pada filter ini.
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {visibleIndices.map(({ q, idx }) => {
              const entry = answers[q.id];
              const isCurrent = idx === currentIndex;
              const isDoubtful = Boolean(entry?.is_doubtful);
              const answered = isQuestionAnswered(q, entry);
              const badge = getNavigatorBadge(q, entry);

              let tileClass =
                'bg-slate-900 border-slate-700/90 text-slate-300 hover:border-slate-500';
              if (isCurrent) {
                tileClass =
                  'bg-blue-600 border-blue-400 text-white ring-2 ring-blue-500/35';
              } else if (isDoubtful) {
                tileClass =
                  'bg-amber-500/20 border-amber-500/70 text-amber-200 hover:bg-amber-500/30';
              } else if (answered) {
                tileClass =
                  'bg-emerald-600/20 border-emerald-500/70 text-emerald-200 hover:bg-emerald-600/30';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onSelectIndex(idx)}
                  className={`relative h-12 rounded-lg border font-mono text-sm font-semibold tabular-nums flex flex-col items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${tileClass}`}
                  aria-label={`Soal ${idx + 1}${answered ? ', sudah dijawab' : ', belum dijawab'}${isDoubtful ? ', ragu-ragu' : ''}`}
                >
                  <span>{idx + 1}</span>
                  {badge && (
                    <span className="text-[9px] leading-none font-bold opacity-90 mt-0.5 truncate max-w-[90%]">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-5 border-t border-slate-800/90 bg-slate-950/40">
        <p className="text-xs font-medium text-slate-400 mb-3">Keterangan Status</p>
        <div className="grid grid-cols-2 gap-2.5 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-blue-600 border border-blue-400 shrink-0" />
            <span>Nomor Aktif</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-emerald-600/30 border border-emerald-500 shrink-0" />
            <span>Sudah Dijawab</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-amber-500/25 border border-amber-500 shrink-0" />
            <span>Ragu-ragu</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-slate-900 border border-slate-700 shrink-0" />
            <span>Belum Dijawab</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
