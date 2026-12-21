// 正文术语高亮：把概念名称与别名渲染为可聚焦、可 Enter 触发的术语按钮

import type { ReactNode } from 'react';
import type { Concept, Id } from '../../contracts';

interface TermEntry {
  term: string;
  conceptId: Id;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildTermIndex(concepts: Concept[]): TermEntry[] {
  const seen = new Set<string>();
  const entries: TermEntry[] = [];
  for (const concept of concepts) {
    const terms = [concept.name, ...concept.aliases];
    for (const term of terms) {
      const clean = term.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ term: clean, conceptId: concept.id });
    }
  }
  return entries.sort((a, b) => b.term.length - a.term.length);
}

export function renderTextWithTerms(
  text: string,
  concepts: Concept[],
  onOpenConcept: (conceptId: Id) => void
): ReactNode {
  const entries = buildTermIndex(concepts);
  if (entries.length === 0 || !text) return text;

  const lookup = new Map(entries.map((entry) => [entry.term.toLowerCase(), entry.conceptId]));
  const pattern = new RegExp(entries.map((entry) => escapeRegExp(entry.term)).join('|'), 'gi');
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match) {
    const matchedText = match[0];
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const conceptId = lookup.get(matchedText.toLowerCase());
    if (conceptId) {
      nodes.push(
        <button
          key={`term-${key++}`}
          type="button"
          className="term-link"
          data-concept-id={conceptId}
          onClick={() => onOpenConcept(conceptId)}
        >
          {matchedText}
        </button>
      );
    } else {
      nodes.push(matchedText);
    }
    lastIndex = match.index + matchedText.length;
    if (matchedText.length === 0) pattern.lastIndex += 1;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}
