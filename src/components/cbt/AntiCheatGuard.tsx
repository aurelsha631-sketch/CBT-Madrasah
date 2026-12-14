import { ShieldAlert, Maximize2, Ban } from 'lucide-react';
import type { ViolationModalState } from '../../hooks/useAntiCheat';

interface AntiCheatGuardProps {
  violationModal: ViolationModalState;
  onDismissViolation: () => void;
  fullscreenBlocked: boolean;
  onReenterFullscreen: () => void;
  shortcutNotice: string | null;
}

export function AntiCheatGuard({
  violationModal,
  onDismissViolation,
  fullscreenBlocked,
  onReenterFullscreen,
  shortcutNotice,
}: AntiCheatGuardProps) {
  return (
    <>
      {/* Subtle non-blocking toast for blocked shortcuts / right-click */}
      {shortcutNotice && (
        <div
          role="status"
          className="fixed bottom-20 right-6 z-40 max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-lg bg-slate-900 border border-amber-500/60 text-amber-100 text-xs font-medium shadow-xl"
        >
          <Ban className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{shortcutNotice}</span>
        </div>
      )}

      {/* Blocking Fullscreen Enforcement Dialog */}
      {fullscreenBlocked && !violationModal.visible && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-[#111827] border border-amber-500/60 rounded-xl p-6">
            <div className="w-11 h-11 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mb-4">
              <Maximize2 className="w-5 h-5 text-amber-400" />
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">
              Mode Layar Penuh Wajib Aktif
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              Sistem mendeteksi Anda keluar dari mode layar penuh. Silakan aktifkan kembali mode layar penuh untuk melanjutkan pengerjaan soal.
            </p>
            <button
              type="button"
              onClick={onReenterFullscreen}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors"
            >
              Kembali ke Mode Layar Penuh
            </button>
          </div>
        </div>
      )}

      {/* Tab / Window Switch Violation Warning Modal */}
      {violationModal.visible && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full bg-[#111827] border border-red-500/60 rounded-xl p-6">
            <div className="flex items-start gap-4 mb-4">
              <div className="w-11 h-11 rounded-lg bg-red-500/15 border border-red-500/40 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Peringatan Pelanggaran Integritas Ujian
                </h3>
                <p className="text-xs font-mono tabular-nums text-red-300 mt-1">
                  Tercatat Pelanggaran {violationModal.violationsCount} dari 2 Toleransi Maksimal
                </p>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-red-950/40 border border-red-800/60 text-sm text-red-100 leading-relaxed mb-6">
              {violationModal.message}
              <p className="mt-2 text-xs text-red-300">
                Pelanggaran ketiga akan mengunci ujian dan mengirimkan jawaban secara otomatis dengan status &ldquo;Dicurigai Curang&rdquo;.
              </p>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  onDismissViolation();
                  if (fullscreenBlocked) {
                    onReenterFullscreen();
                  }
                }}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                Saya Mengerti, Lanjutkan Ujian
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
