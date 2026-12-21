// 别名匹配纯函数：大小写 / 空白 / 全半角归一化后匹配概念名称与别名，
// 并返回提及在原文中的位置（start/end 可直接切原文）。

import type { Concept, Id } from '../../contracts';

export type MatchType = 'exact' | 'alias';

export interface Mention {
  conceptId: Id;
  conceptName: string;
  matchedTerm: string;
  matchedText: string;
  matchType: MatchType;
  start: number; // 原文下标（含）
  end: number; // 原文下标（不含）
}

export interface ConceptMatch {
  conceptId: Id;
  conceptName: string;
  matchType: MatchType;
  matchedTerm: string;
  inTitle: boolean;
  mentions: Mention[];
}

export interface AliasMatchResult {
  matches: ConceptMatch[];
  mentions: Mention[];
  unmatched: string[];
}

export interface MatchInput {
  title?: string;
  text: string;
}

export interface HighlightPart {
  text: string;
  mention?: Mention;
}

interface NormalizedText {
  text: string;
  starts: number[];
  ends: number[];
}

interface TermEntry {
  concept: Concept;
  term: string;
  normalized: string;
  matchType: MatchType;
}

const STOP_PREFIX =
  /^(让|使|的|在|当|与|和|是|对|把|用|将|会|能|可|要|有|为|从|到|及|或|等|了|着|过|如何|为什么|怎么|什么)/u;

function normalizeWithMap(input: string): NormalizedText {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;

  for (const ch of input) {
    const width = ch.length;
    const normalized = ch.normalize('NFKC').toLowerCase();
    for (const part of normalized) {
      if (/\s/u.test(part)) continue;
      text += part;
      starts.push(index);
      ends.push(index + width);
    }
    index += width;
  }

  return { text, starts, ends };
}

/** 归一化文本：NFKC（全半角）+ 小写 + 去除全部空白。 */
export function normalizeText(input: string): string {
  return normalizeWithMap(input).text;
}

/** 归一化单个名称/别名。 */
export function normalizeTerm(input: string): string {
  return normalizeText(input);
}

function buildTerms(concepts: Concept[]): TermEntry[] {
  const entries: TermEntry[] = [];
  const seen = new Set<string>();

  for (const concept of concepts) {
    const nameNorm = normalizeTerm(concept.name);
    if (nameNorm) {
      const key = `${concept.id}::exact::${nameNorm}`;
      if (!seen.has(key)) {
        seen.add(key);
        entries.push({ concept, term: concept.name, normalized: nameNorm, matchType: 'exact' });
      }
    }
    for (const alias of concept.aliases) {
      const aliasNorm = normalizeTerm(alias);
      if (!aliasNorm || aliasNorm === nameNorm) continue;
      const key = `${concept.id}::alias::${aliasNorm}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ concept, term: alias, normalized: aliasNorm, matchType: 'alias' });
    }
  }

  return entries;
}

function collectMentions(input: string, concepts: Concept[]): Mention[] {
  const normalized = normalizeWithMap(input);
  if (!normalized.text) return [];

  const terms = buildTerms(concepts);
  const candidates: Array<Mention & { length: number; priority: number }> = [];

  for (const entry of terms) {
    const needle = entry.normalized;
    if (!needle) continue;
    let from = 0;
    while (from <= normalized.text.length - needle.length) {
      const at = normalized.text.indexOf(needle, from);
      if (at === -1) break;
      const nStart = at;
      const nEnd = at + needle.length;
      const start = normalized.starts[nStart];
      const end = normalized.ends[nEnd - 1];
      candidates.push({
        conceptId: entry.concept.id,
        conceptName: entry.concept.name,
        matchedTerm: entry.term,
        matchedText: input.slice(start, end),
        matchType: entry.matchType,
        start,
        end,
        length: nEnd - nStart,
        priority: entry.matchType === 'exact' ? 0 : 1,
      });
      from = at + 1;
    }
  }

  candidates.sort(
    (a, b) =>
      a.start - b.start ||
      b.length - a.length ||
      a.priority - b.priority ||
      a.conceptId.localeCompare(b.conceptId)
  );

  const result: Mention[] = [];
  let lastEnd = -1;
  for (const candidate of candidates) {
    if (candidate.start < lastEnd) continue;
    result.push({
      conceptId: candidate.conceptId,
      conceptName: candidate.conceptName,
      matchedTerm: candidate.matchedTerm,
      matchedText: candidate.matchedText,
      matchType: candidate.matchType,
      start: candidate.start,
      end: candidate.end,
    });
    lastEnd = candidate.end;
  }

  return result;
}

/** 找出文本中所有非重叠的概念提及（同一位置优先最长、精确匹配）。 */
export function findMentions(text: string, concepts: Concept[]): Mention[] {
  return collectMentions(text, concepts);
}

function extractTitleChunks(title: string): string[] {
  return title
    .split(/[：:，,。；;、|｜/／—–\n\r\t()（）【】\[\]「」《》]+/u)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length >= 2 && chunk.length <= 24 && !STOP_PREFIX.test(chunk));
}

/**
 * 分析导入文本/标题：
 * - matches：命中的已有概念（精确名称 exact / 别名 alias），含提及位置
 * - mentions：正文中的提及（按位置排序、互不重叠）
 * - unmatched：标题中未被任何概念名称/别名覆盖的片段
 */
export function matchConcepts(input: MatchInput, concepts: Concept[]): AliasMatchResult {
  const title = input.title ?? '';
  const text = input.text ?? '';
  const titleMentions = collectMentions(title, concepts);
  const textMentions = collectMentions(text, concepts);
  const conceptById = new Map(concepts.map((concept) => [concept.id, concept]));
  const matchesById = new Map<Id, ConceptMatch>();

  const register = (
    conceptId: Id,
    matchType: MatchType,
    matchedTerm: string,
    inTitle: boolean,
    mention?: Mention
  ): void => {
    const existing = matchesById.get(conceptId);
    if (!existing) {
      const concept = conceptById.get(conceptId);
      if (!concept) return;
      matchesById.set(conceptId, {
        conceptId,
        conceptName: concept.name,
        matchType,
        matchedTerm,
        inTitle,
        mentions: mention ? [mention] : [],
      });
      return;
    }
    if (matchType === 'exact') {
      existing.matchType = 'exact';
      existing.matchedTerm = matchedTerm;
    }
    if (inTitle) existing.inTitle = true;
    if (mention) existing.mentions.push(mention);
  };

  for (const mention of titleMentions) {
    register(mention.conceptId, mention.matchType, mention.matchedTerm, true);
  }
  for (const mention of textMentions) {
    register(mention.conceptId, mention.matchType, mention.matchedTerm, false, mention);
  }

  const matches = Array.from(matchesById.values()).sort((a, b) => {
    if (a.inTitle !== b.inTitle) return a.inTitle ? -1 : 1;
    if (a.mentions.length !== b.mentions.length) return b.mentions.length - a.mentions.length;
    if (a.matchType !== b.matchType) return a.matchType === 'exact' ? -1 : 1;
    return a.conceptName.localeCompare(b.conceptName);
  });

  const allTerms = buildTerms(concepts).map((entry) => entry.normalized);
  const seenUnmatched = new Set<string>();
  const unmatched: string[] = [];
  for (const chunk of extractTitleChunks(title)) {
    const norm = normalizeTerm(chunk);
    if (!norm) continue;
    const covered = allTerms.some((term) => term && (norm.includes(term) || term.includes(norm)));
    if (covered) continue;
    if (seenUnmatched.has(norm)) continue;
    seenUnmatched.add(norm);
    unmatched.push(chunk);
  }

  return { matches, mentions: textMentions, unmatched };
}

/**
 * 从导入文本中提出「可能的新概念」候选：
 * - 常见截断采样词（Top-k / Top-p 采样）
 * - 标题主词（冒号前）与 Markdown 标题主词
 * 已存在于 concepts（名称/别名）的不会重复建议。
 */
export function suggestNewConcepts(input: MatchInput, concepts: Concept[]): string[] {
  const title = input.title ?? '';
  const text = input.text ?? '';
  const existing = new Set<string>();
  for (const concept of concepts) {
    const nameNorm = normalizeTerm(concept.name);
    if (nameNorm) existing.add(nameNorm);
    for (const alias of concept.aliases) {
      const aliasNorm = normalizeTerm(alias);
      if (aliasNorm) existing.add(aliasNorm);
    }
  }

  const suggestions: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string): void => {
    const display = raw.replace(/\s+/gu, ' ').trim().replace(/^[：:，,。；;、\s]+|[：:，,。；;、\s]+$/gu, '');
    const norm = normalizeTerm(display);
    if (!norm || norm.length < 2 || norm.length > 40) return;
    if (existing.has(norm)) return;
    for (const term of existing) {
      if (term.length >= 2 && norm.includes(term)) return;
    }
    if (seen.has(norm)) return;
    seen.add(norm);
    suggestions.push(display);
  };

  const topP = /Top-[kp]\s*采样/giu;
  let match: RegExpExecArray | null;
  while ((match = topP.exec(text)) !== null) {
    push(match[0]);
  }

  const titleMain = title.split(/[：:]/u)[0]?.trim();
  if (titleMain && !STOP_PREFIX.test(titleMain)) push(titleMain);

  const headingPattern = /^#{1,6}\s+(.+)$/gmu;
  while ((match = headingPattern.exec(text)) !== null) {
    const headingMain = match[1].split(/[：:]/u)[0]?.trim();
    if (headingMain && !STOP_PREFIX.test(headingMain)) push(headingMain);
  }

  return suggestions;
}

/** 把文本按提及切成高亮片段，便于渲染 <mark>。 */
export function highlightMentions(text: string, mentions: Mention[]): HighlightPart[] {
  const sorted = [...mentions]
    .filter((mention) => mention.start >= 0 && mention.end <= text.length && mention.end > mention.start)
    .sort((a, b) => a.start - b.start);
  const parts: HighlightPart[] = [];
  let cursor = 0;

  for (const mention of sorted) {
    if (mention.start < cursor) continue;
    if (mention.start > cursor) parts.push({ text: text.slice(cursor, mention.start) });
    parts.push({ text: text.slice(mention.start, mention.end), mention });
    cursor = mention.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}
