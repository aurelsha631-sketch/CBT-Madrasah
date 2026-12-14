import { useState } from 'react';
import { ImageOff, ZoomIn, X } from 'lucide-react';

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  zoomable?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'Visual tidak tersedia',
  zoomable = false,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-slate-900/90 border border-slate-800 text-slate-500 rounded-lg p-4 ${className}`}
      >
        <ImageOff className="w-5 h-5" />
        <span className="text-xs text-center">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <>
      <div className={`relative group overflow-hidden ${zoomable ? 'cursor-zoom-in' : ''}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          onClick={zoomable ? () => setZoomed(true) : undefined}
          className={className}
        />
        {zoomable && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/85 border border-slate-700 text-xs font-medium text-slate-100 hover:bg-slate-900 transition-colors whitespace-nowrap"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            Perbesar Gambar
          </button>
        )}
      </div>

      {zoomable && zoomed && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Gambar Stimulus"
        >
          <div
            className="relative max-w-5xl w-full bg-slate-900 border border-slate-700 rounded-xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
              <span className="text-sm font-medium text-slate-200">{alt}</span>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
                Tutup
              </button>
            </div>
            <div className="flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={src}
                alt={alt}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
