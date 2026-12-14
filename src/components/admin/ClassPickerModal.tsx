import { useEffect, useState, type FormEvent } from 'react';
import { GraduationCap, Check, X, PenLine, RotateCcw } from 'lucide-react';
import { CLASS_LEVEL_PRESETS } from '../../types/cbt';

interface ClassPickerModalProps {
  open: boolean;
  currentClass: string;
  saving?: boolean;
  onClose: () => void;
  onSelect: (classValue: string) => void | Promise<void>;
}

export function ClassPickerModal({
  open,
  currentClass,
  saving = false,
  onClose,
  onSelect,
}: ClassPickerModalProps) {
  const isCurrentCustom =
    Boolean(currentClass.trim()) && !CLASS_LEVEL_PRESETS.includes(currentClass.trim());

  const [showOtherInput, setShowOtherInput] = useState(isCurrentCustom);
  const [customClass, setCustomClass] = useState(isCurrentCustom ? currentClass : '');

  useEffect(() => {
    if (!open) return;
    const custom =
      Boolean(currentClass.trim()) && !CLASS_LEVEL_PRESETS.includes(currentClass.trim());
    setShowOtherInput(custom);
    setCustomClass(custom ? currentClass : '');
  }, [open, currentClass]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleApplyCustom = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customClass.trim();
    if (!trimmed) return;
    void onSelect(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#111827] border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-start gap-2.5">
            <GraduationCap className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h3 id="class-picker-title" className="font-display text-base font-bold text-white">
                Pilih Kelas
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pilihan kelas ini terintegrasi otomatis dengan pembuatan butir soal dan cetak/unduh Kartu Ujian.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pop-up pilih kelas"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grid Kelas 1 - Kelas 12 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pilih Jenjang Kelas (1 – 12)</span>
            {currentClass && (
              <span className="font-mono text-blue-300">Aktif: {currentClass}</span>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {CLASS_LEVEL_PRESETS.map((cls) => {
              const active = currentClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  disabled={saving}
                  onClick={() => void onSelect(cls)}
                  className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap tabular-nums disabled:opacity-50 ${
                    active
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-[#0B1120] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <span>{cls}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pilihan lainnya */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => setShowOtherInput((prev) => !prev)}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors ${
              showOtherInput || isCurrentCustom
                ? 'bg-blue-600/15 border-blue-500 text-blue-200'
                : 'bg-[#0B1120] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <PenLine className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Pilihan lainnya</span>
            </span>
            <span className="text-[11px] font-normal text-slate-400">
              {isCurrentCustom ? currentClass : 'Tulis nama kelas / rombel khusus'}
            </span>
          </button>

          {showOtherInput && (
            <form onSubmit={handleApplyCustom} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                autoFocus
                maxLength={80}
                value={customClass}
                onChange={(e) => setCustomClass(e.target.value)}
                placeholder="Contoh: Kelas IX-A, XII IPA 1, PAUD/RA, Umum..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={saving || !customClass.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                {saving ? 'Menyimpan...' : 'Terapkan'}
              </button>
            </form>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800">
          <button
            type="button"
            disabled={saving || !currentClass}
            onClick={() => void onSelect('')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Semua Kelas</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
