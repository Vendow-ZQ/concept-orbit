// LaTeX 公式渲染：使用 KaTeX（构建时随包发布，运行时不联网）。
import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface LatexProps {
  latex: string;
  display?: boolean;
  className?: string;
}

export function Latex({ latex, display = false, className }: LatexProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return null;
    }
  }, [latex, display]);

  if (!html) {
    return <code className={`wiki-latex-fallback ${className ?? ''}`.trim()}>{latex}</code>;
  }

  return (
    <span
      className={`wiki-latex${display ? ' wiki-latex--display' : ''} ${className ?? ''}`.trim()}
      // KaTeX 输出由本地可信种子/受控内容生成，不包含用户任意 HTML
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
