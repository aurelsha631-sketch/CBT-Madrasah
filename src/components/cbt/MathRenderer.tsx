import { useEffect, useMemo, useRef } from 'react';
import katex from 'katex';
import { parseLatexSegments } from '../../lib/katex-utils';

interface MathTokenProps {
  formula: string;
  displayMode: boolean;
}

function MathToken({ formula, displayMode }: MathTokenProps) {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(formula, el, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      el.textContent = formula;
    }
  }, [formula, displayMode]);

  return (
    <span
      ref={ref}
      className={displayMode ? 'block my-2 overflow-x-auto py-1' : 'inline-block align-baseline mx-0.5'}
    />
  );
}

interface MathRendererProps {
  content: string;
  className?: string;
}

export function MathRenderer({ content, className = '' }: MathRendererProps) {
  const segments = useMemo(() => parseLatexSegments(content), [content]);

  return (
    <div className={`leading-relaxed whitespace-pre-line break-words ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <span key={idx}>{seg.content}</span>;
        }
        return (
          <MathToken
            key={idx}
            formula={seg.content}
            displayMode={seg.type === 'block-math'}
          />
        );
      })}
    </div>
  );
}
