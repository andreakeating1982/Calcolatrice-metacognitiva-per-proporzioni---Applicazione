import katex from 'katex';
import { equationToLatex } from '@/lib/equationNotationLatex';
import { schoolMonomialNotation } from '@/lib/schoolMonomialNotation';
export { equationToLatex } from '@/lib/equationNotationLatex';

export function MathFormula({ latex, label }: { latex: string; label?: string }) {
  const displayed = schoolMonomialNotation(latex);
  const html = katex.renderToString(displayed, { throwOnError: false, strict: false, trust: false });
  return <span className="math-content" aria-label={label ?? displayed} dangerouslySetInnerHTML={{ __html: html }} />;
}

