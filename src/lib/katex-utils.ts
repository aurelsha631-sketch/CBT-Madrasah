export interface MathSegment {
  type: 'text' | 'inline-math' | 'block-math';
  content: string;
}

/**
 * Splits a string containing plain text, inline $...$, and display $$...$$ LaTeX formulas
 * into safe tokens rendered individually without raw HTML injection.
 */
export function parseLatexSegments(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  const regex = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }

    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({
        type: 'block-math',
        content: token.slice(2, -2).trim(),
      });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({
        type: 'inline-math',
        content: token.slice(1, -1).trim(),
      });
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

export const KATEX_SNIPPETS: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'Pecahan', snippet: '$\\frac{a}{b}$', title: 'Pecahan a/b' },
  { label: 'Akar', snippet: '$\\sqrt{x}$', title: 'Akar kuadrat' },
  { label: 'Pangkat', snippet: '$x^{2}$', title: 'Pangkat' },
  { label: 'Indeks', snippet: '$x_{1}$', title: 'Subskrip' },
  { label: 'Kuadratik', snippet: '$$x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$', title: 'Rumus ABC' },
  { label: 'Integral', snippet: '$$\\int_{a}^{b} f(x)\\,dx$$', title: 'Integral tentu' },
  { label: 'Sigma', snippet: '$\\sum_{i=1}^{n} x_i$', title: 'Notasi Sigma' },
  { label: 'Limit', snippet: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$', title: 'Limit fungsi' },
  { label: 'Reaksi', snippet: '$\\text{A} + \\text{B} \\rightleftharpoons \\text{C}$', title: 'Kesetimbangan kimia' },
  { label: 'Derajat', snippet: '$90^\\circ$', title: 'Simbol derajat' },
];
