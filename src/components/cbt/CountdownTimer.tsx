import { Clock, AlertTriangle } from 'lucide-react';

interface CountdownTimerProps {
  remainingSeconds: number;
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function CountdownTimer({ remainingSeconds }: CountdownTimerProps) {
  const isCritical = remainingSeconds <= 300; // < 5 minutes warning

  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border font-mono tabular-nums transition-colors shrink-0 ${
        isCritical
          ? 'bg-red-950/70 border-red-500/60 text-red-200'
          : 'bg-slate-900 border-slate-800 text-slate-100'
      }`}
      aria-live="polite"
      aria-label={`Sisa waktu ${formatSeconds(remainingSeconds)}`}
    >
      {isCritical ? (
        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
      ) : (
        <Clock className="w-4 h-4 text-blue-400 shrink-0" />
      )}
      <div className="flex items-baseline gap-2">
        <span className="text-base font-semibold tracking-tight">
          {formatSeconds(remainingSeconds)}
        </span>
        {isCritical && (
          <span className="text-xs font-sans font-medium text-red-300 whitespace-nowrap">
            Waktu Hampir Habis
          </span>
        )}
      </div>
    </div>
  );
}
