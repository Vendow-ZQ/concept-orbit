// 文本提及 hook：把别名匹配结果按文本/概念缓存。

import { useMemo } from 'react';
import type { Concept } from '../../contracts';
import { findMentions, matchConcepts, type AliasMatchResult, type Mention } from './aliasMatch';

export function useMentions(text: string, concepts: Concept[]): Mention[] {
  return useMemo(() => findMentions(text, concepts), [text, concepts]);
}

export function useMatchConcepts(
  input: { title?: string; text: string },
  concepts: Concept[]
): AliasMatchResult {
  const { title, text } = input;
  return useMemo(() => matchConcepts({ title, text }, concepts), [title, text, concepts]);
}
