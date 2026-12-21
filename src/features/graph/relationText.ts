// 关系中文说明与证据解析纯函数（EdgeEvidence 与 RelationList 共用）。

import type { Evidence, Id, RelationKind, Source } from '../../contracts';
import type { ResolvedEvidence } from './types';

export function describeRelation(kind: RelationKind, fromName: string, toName: string): string {
  switch (kind) {
    case 'prereq':
      return `${fromName} 是 ${toName} 的前置基础：理解 ${toName} 需要先掌握 ${fromName}。`;
    case 'applies':
      return `${fromName} 应用于 ${toName}：${toName} 会用到 ${fromName}。`;
    case 'related':
      return `${fromName} 与 ${toName} 相关：可对照理解两者的联系与区别。`;
  }
}

export function resolveEvidences(
  evidenceIds: Id[],
  evidences: Evidence[],
  sources: Source[]
): ResolvedEvidence[] {
  const evidenceMap = new Map(evidences.map((item) => [item.id, item]));
  const sourceMap = new Map(sources.map((item) => [item.id, item]));
  const seen = new Set<Id>();
  const result: ResolvedEvidence[] = [];

  for (const id of evidenceIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const evidence = evidenceMap.get(id);
    if (!evidence) {
      result.push({
        id,
        quote: '',
        course: '',
        sourceId: '',
        sourceTitle: '来源缺失',
        segmentId: '',
        segmentLabel: '补充来源',
        missing: true,
      });
      continue;
    }
    const source = sourceMap.get(evidence.sourceId);
    const segment = source?.segments.find((item) => item.id === evidence.segmentId);
    result.push({
      id,
      quote: evidence.quote,
      course: source?.course ?? '',
      sourceId: evidence.sourceId,
      sourceTitle: source?.title ?? '来源缺失',
      segmentId: evidence.segmentId,
      segmentLabel: segment?.label ?? '原文位置缺失',
      missing: !source || !segment,
    });
  }

  return result;
}
