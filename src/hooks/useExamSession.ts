import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnswerPayload, ExamResult } from '../types/cbt';

export interface LocalAnswerState extends AnswerPayload {
  updated_at: string;
}

export type ConnectionState = 'online' | 'syncing' | 'offline';

interface UseExamSessionOptions {
  sessionId: string;
  token: string;
  initialRemainingSeconds: number;
  initialAnswers: Record<string, LocalAnswerState>;
  onTimeExpired: (result?: ExamResult) => void;
  onSessionReset: () => void;
}

export function useExamSession({
  sessionId,
  token,
  initialRemainingSeconds,
  initialAnswers,
  onTimeExpired,
  onSessionReset,
}: UseExamSessionOptions) {
  const storageKey = `cbt_offline_cache_${sessionId}`;

  const [answers, setAnswers] = useState<Record<string, LocalAnswerState>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const cached = JSON.parse(raw) as Record<string, LocalAnswerState>;
        return { ...initialAnswers, ...cached };
      }
    } catch {
      // ignore storage read errors
    }
    return initialAnswers;
  });

  const [remainingSeconds, setRemainingSeconds] = useState<number>(initialRemainingSeconds);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const pendingQueueRef = useRef<Record<string, LocalAnswerState>>({});
  const debounceTimerRef = useRef<number | null>(null);
  const expiredTriggeredRef = useRef(false);

  const flushPendingAnswers = useCallback(async () => {
    const entries = Object.entries(pendingQueueRef.current);
    if (entries.length === 0) return true;

    const payload = entries.map(([question_id, val]) => ({
      question_id,
      selected_option: val.selected_option ?? null,
      selected_options: val.selected_options,
      matching_answers: val.matching_answers,
      true_false_answers: val.true_false_answers,
      text_answer: val.text_answer,
      is_doubtful: val.is_doubtful,
    }));

    setConnectionState('syncing');
    try {
      const res = await fetch('/api/student/answers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ answers: payload }),
      });

      if (res.status === 404) {
        onSessionReset();
        return false;
      }

      if (res.status === 409) {
        const data = await res.json();
        if (data.auto_submitted) {
          onTimeExpired(data.result);
        }
        return false;
      }

      if (!res.ok) {
        setConnectionState('offline');
        return false;
      }

      const data = await res.json();
      for (const [qid, sentVal] of entries) {
        if (pendingQueueRef.current[qid]?.updated_at === sentVal.updated_at) {
          delete pendingQueueRef.current[qid];
        }
      }
      if (typeof data.remaining_seconds === 'number') {
        setRemainingSeconds(data.remaining_seconds);
      }
      setLastSyncedAt(data.synced_at ?? new Date().toISOString());
      setConnectionState('online');
      return true;
    } catch {
      setConnectionState('offline');
      return false;
    }
  }, [token, onSessionReset, onTimeExpired]);

  const updateAnswer = useCallback(
    (questionId: string, patch: Partial<AnswerPayload>) => {
      const now = new Date().toISOString();
      setAnswers((prev) => {
        const current: LocalAnswerState = prev[questionId] ?? {
          selected_option: null,
          is_doubtful: false,
          updated_at: now,
        };
        const updated: LocalAnswerState = {
          ...current,
          ...patch,
          selected_option:
            patch.selected_option !== undefined ? patch.selected_option : current.selected_option,
          is_doubtful: patch.is_doubtful !== undefined ? patch.is_doubtful : current.is_doubtful,
          updated_at: now,
        };
        const nextMap = { ...prev, [questionId]: updated };
        try {
          localStorage.setItem(storageKey, JSON.stringify(nextMap));
        } catch {
          // ignore quota error
        }
        pendingQueueRef.current[questionId] = updated;
        return nextMap;
      });

      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushPendingAnswers();
      }, 650);
    },
    [storageKey, flushPendingAnswers],
  );

  useEffect(() => {
    const onOffline = () => setConnectionState('offline');
    const onOnline = () => {
      setConnectionState('syncing');
      void flushPendingAnswers();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushPendingAnswers]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (!expiredTriggeredRef.current) {
            expiredTriggeredRef.current = true;
            onTimeExpired();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onTimeExpired]);

  useEffect(() => {
    const syncInterval = window.setInterval(async () => {
      try {
        const res = await fetch('/api/student/session', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 404) {
          onSessionReset();
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.remaining_seconds === 'number') {
          setRemainingSeconds(data.remaining_seconds);
        }
        if (data.auto_submitted) {
          onTimeExpired(data.result);
        }
        if (Object.keys(pendingQueueRef.current).length > 0) {
          void flushPendingAnswers();
        } else {
          setConnectionState('online');
        }
      } catch {
        setConnectionState('offline');
      }
    }, 30000);

    return () => window.clearInterval(syncInterval);
  }, [token, onSessionReset, onTimeExpired, flushPendingAnswers]);

  const clearLocalCache = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }, [storageKey]);

  const getAllAnswersArray = useCallback(() => {
    return Object.entries(answers).map(([question_id, val]) => ({
      question_id,
      selected_option: val.selected_option ?? null,
      selected_options: val.selected_options,
      matching_answers: val.matching_answers,
      true_false_answers: val.true_false_answers,
      text_answer: val.text_answer,
      is_doubtful: val.is_doubtful,
    }));
  }, [answers]);

  return {
    answers,
    remainingSeconds,
    connectionState,
    lastSyncedAt,
    updateAnswer,
    flushPendingAnswers,
    clearLocalCache,
    getAllAnswersArray,
  };
}
