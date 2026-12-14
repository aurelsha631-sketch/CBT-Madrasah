import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExamResult } from '../types/cbt';
import { playCheatAlertSound } from '../lib/cheat-audio';

export interface ViolationModalState {
  visible: boolean;
  durationSeconds: number;
  violationsCount: number;
  message: string;
}

interface UseAntiCheatOptions {
  enabled: boolean;
  token: string;
  initialViolations: number;
  cheatAudioEnabled?: boolean;
  cheatAudioVolume?: number;
  onDisqualified: (result: ExamResult | null) => void;
}

export function useAntiCheat({
  enabled,
  token,
  initialViolations,
  cheatAudioEnabled = true,
  cheatAudioVolume = 80,
  onDisqualified,
}: UseAntiCheatOptions) {
  const [violationsCount, setViolationsCount] = useState(initialViolations);
  const [violationModal, setViolationModal] = useState<ViolationModalState>({
    visible: false,
    durationSeconds: 0,
    violationsCount: initialViolations,
    message: '',
  });
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(true);
  const [shortcutNotice, setShortcutNotice] = useState<string | null>(null);

  const leaveStartedAtRef = useRef<number | null>(null);
  const leaveTypeRef = useRef<'tab_switch' | 'window_blur'>('tab_switch');
  const submittingViolationRef = useRef(false);
  const noticeTimeoutRef = useRef<number | null>(null);
  const fullscreenEverEnteredRef = useRef(false);

  const triggerShortcutNotice = useCallback(
    (msg: string) => {
      setShortcutNotice(msg);
      if (cheatAudioEnabled && cheatAudioVolume > 0) {
        playCheatAlertSound(cheatAudioVolume, 'notice');
      }
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
      noticeTimeoutRef.current = window.setTimeout(() => {
        setShortcutNotice(null);
      }, 3200);
    },
    [cheatAudioEnabled, cheatAudioVolume],
  );

  const reportViolation = useCallback(
    async (
      type: 'tab_switch' | 'window_blur' | 'fullscreen_exit',
      durationSeconds: number,
      customMessage?: string,
    ) => {
      if (submittingViolationRef.current || !enabled) return;
      submittingViolationRef.current = true;

      const msg =
        customMessage ??
        `Sistem mendeteksi Anda meninggalkan halaman ujian selama ${durationSeconds} detik. Jika terjadi untuk kedua kalinya, maka ujian dapat diakhiri otomatis.`;

      try {
        const res = await fetch('/api/student/violation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type,
            duration_seconds: durationSeconds,
            message: msg,
          }),
        });
        const data = await res.json();
        const nextCount =
          typeof data.violations_count === 'number'
            ? data.violations_count
            : violationsCount + 1;
        setViolationsCount(nextCount);

        if (data.disqualified || nextCount >= 3) {
          if (cheatAudioEnabled && cheatAudioVolume > 0) {
            playCheatAlertSound(cheatAudioVolume, 'critical');
          }
          onDisqualified(data.result ?? null);
        } else {
          if (cheatAudioEnabled && cheatAudioVolume > 0) {
            playCheatAlertSound(cheatAudioVolume, 'warning');
          }
          setViolationModal({
            visible: true,
            durationSeconds,
            violationsCount: nextCount,
            message: msg,
          });
        }
      } catch {
        // Offline fallback violation counting
        setViolationsCount((prev) => {
          const next = prev + 1;
          if (next >= 3) {
            if (cheatAudioEnabled && cheatAudioVolume > 0) {
              playCheatAlertSound(cheatAudioVolume, 'critical');
            }
            onDisqualified(null);
          } else {
            if (cheatAudioEnabled && cheatAudioVolume > 0) {
              playCheatAlertSound(cheatAudioVolume, 'warning');
            }
            setViolationModal({
              visible: true,
              durationSeconds,
              violationsCount: next,
              message: msg,
            });
          }
          return next;
        });
      } finally {
        submittingViolationRef.current = false;
      }
    },
    [enabled, token, violationsCount, cheatAudioEnabled, cheatAudioVolume, onDisqualified],
  );

  const requestFullscreen = useCallback(async () => {
    if (!document.documentElement.requestFullscreen) {
      setFullscreenSupported(false);
      setFullscreenBlocked(false);
      return false;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      fullscreenEverEnteredRef.current = true;
      setFullscreenBlocked(false);
      return true;
    } catch {
      // Embedded iframe may restrict fullscreen API; allow graceful fallback without deadlocking user
      setFullscreenSupported(false);
      setFullscreenBlocked(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    if (document.fullscreenElement) {
      fullscreenEverEnteredRef.current = true;
    }

    const handleLeaveStart = (type: 'tab_switch' | 'window_blur') => {
      if (leaveStartedAtRef.current === null) {
        leaveStartedAtRef.current = Date.now();
        leaveTypeRef.current = type;
      }
    };

    const handleReturn = () => {
      if (leaveStartedAtRef.current === null) return;
      const elapsedSec = Math.round((Date.now() - leaveStartedAtRef.current) / 1000);
      const leaveType = leaveTypeRef.current;
      leaveStartedAtRef.current = null;

      if (elapsedSec >= 5) {
        void reportViolation(
          leaveType,
          elapsedSec,
          `Sistem mendeteksi Anda meninggalkan halaman ujian selama ${elapsedSec} detik. Jika terjadi untuk kedua kalinya, maka ujian dapat diakhiri otomatis.`,
        );
      } else if (elapsedSec >= 2) {
        triggerShortcutNotice(
          `Peringatan: Jangan meninggalkan halaman ujian (${elapsedSec} dtk terdeteksi).`,
        );
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleLeaveStart('tab_switch');
      } else {
        handleReturn();
      }
    };

    const onBlur = () => {
      handleLeaveStart('window_blur');
    };

    const onFocus = () => {
      handleReturn();
    };

    const onFullscreenChange = () => {
      if (!document.fullscreenElement && fullscreenEverEnteredRef.current) {
        setFullscreenBlocked(true);
        void reportViolation(
          'fullscreen_exit',
          5,
          'Anda keluar dari mode layar penuh (Fullscreen). Harap kembali ke mode layar penuh untuk melanjutkan ujian.',
        );
      } else if (document.fullscreenElement) {
        fullscreenEverEnteredRef.current = true;
        setFullscreenBlocked(false);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      triggerShortcutNotice('Klik kanan dinonaktifkan selama ujian berlangsung.');
    };

    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerShortcutNotice('Aksi salin/tempel dinonaktifkan demi integritas ujian.');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      const blockedCombo =
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (ctrlOrMeta && ['c', 'v', 'x', 'u', 's', 'p', 'a'].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key));

      if (blockedCombo) {
        e.preventDefault();
        e.stopPropagation();
        triggerShortcutNotice('Pintasan keyboard tersebut diblokir selama ujian.');
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onClipboard);
    document.addEventListener('cut', onClipboard);
    document.addEventListener('paste', onClipboard);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onClipboard);
      document.removeEventListener('cut', onClipboard);
      document.removeEventListener('paste', onClipboard);
      window.removeEventListener('keydown', onKeyDown, true);
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, [enabled, reportViolation, triggerShortcutNotice]);

  const dismissViolationModal = useCallback(() => {
    setViolationModal((prev) => ({ ...prev, visible: false }));
  }, []);

  return {
    violationsCount,
    violationModal,
    dismissViolationModal,
    fullscreenBlocked,
    fullscreenSupported,
    requestFullscreen,
    shortcutNotice,
  };
}
