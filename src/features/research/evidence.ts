// 引文定位与高亮切分：任何一层缺失都降级为「来源缺失，请补充」

import type { Evidence, Source, SourceSegment } from '../../contracts';

export type EvidenceView =
  | { status: 'ok'; evidence: Evidence; source: Source; segment: SourceSegment }
  | { status: 'missing'; reason: string };

export function resolveEvidenceView(evidence: Evidence | undefined, sources: Source[]): EvidenceView {
  if (!evidence) return { status: 'missing', reason: '未找到该引文记录' };
  const source = sources.find((item) => item.id === evidence.sourceId);
  if (!source) return { status: 'missing', reason: '未找到引文所属来源' };
  const segment = source.segments.find((item) => item.id === evidence.segmentId);
  if (!segment) return { status: 'missing', reason: '未找到引文对应的原文段落' };
  return { status: 'ok', evidence, source, segment };
}

export interface HighlightSplit {
  before: string;
  match: string;
  after: string;
  found: boolean;
}

export function splitHighlight(text: string, quote: string): HighlightSplit {
  const index = quote ? text.indexOf(quote) : -1;
  if (index < 0) {
    return { before: text, match: quote, after: '', found: false };
  }
  return {
    before: text.slice(0, index),
    match: quote,
    after: text.slice(index + quote.length),
    found: true,
  };
}
