// ChangeSet 领域逻辑：构造幂等键、应用 WikiPatch、关系去重、证据校验与原子确认。

import type {
  ChangeSet,
  Concept,
  Evidence,
  Id,
  PendingRelation,
  Relation,
  Source,
  SourceSegment,
  Store,
  WikiPatch,
  WikiSection,
} from '../../contracts';
import { normalizeTerm } from './aliasMatch';

export interface CreateChangeSetInput {
  conceptId: Id;
  requestId?: Id;
  blockId?: Id;
  baseRevision: number;
  patch: WikiPatch;
  newEvidence?: Evidence[];
  newRelations?: PendingRelation[];
  createdAt?: string;
}

export interface ApplyWikiPatchOptions {
  updatedBy?: 'user' | 'model';
  now?: string;
}

export interface ConfirmResult {
  applied: boolean;
  concept?: Concept;
  changeSet: ChangeSet;
  relations: Relation[];
}

/** 稳定 FNV-1a 哈希，用于生成确定性 ID 与幂等键。 */
export function stableHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function canonicalPatch(patch: WikiPatch): Record<string, unknown> {
  return {
    summary: patch.summary ?? null,
    addSections: patch.addSections ?? [],
    replaceSections: patch.replaceSections ?? [],
    addAliases: patch.addAliases ?? [],
  };
}

/** 同一条变更（同概念、同补丁、同证据、同关系）得到同一个幂等键。 */
export function makeIdempotencyKey(input: {
  conceptId: Id;
  patch: WikiPatch;
  newEvidence: Evidence[];
  newRelations: PendingRelation[];
}): string {
  const payload = {
    conceptId: input.conceptId,
    patch: canonicalPatch(input.patch),
    newEvidence: input.newEvidence.map((evidence) => ({
      sourceId: evidence.sourceId,
      segmentId: evidence.segmentId,
      quote: evidence.quote,
    })),
    newRelations: input.newRelations.map((relation) => ({
      from: relation.from,
      to: relation.to,
      kind: relation.kind,
      evidenceIds: [...relation.evidenceIds],
      manualReason: relation.manualReason ?? null,
    })),
  };
  return `idem-${stableHash(JSON.stringify(payload))}`;
}

export function createChangeSet(input: CreateChangeSetInput): ChangeSet {
  const newEvidence = input.newEvidence ?? [];
  const newRelations = input.newRelations ?? [];
  const idempotencyKey = makeIdempotencyKey({
    conceptId: input.conceptId,
    patch: input.patch,
    newEvidence,
    newRelations,
  });
  const digest = idempotencyKey.replace(/^idem-/, '');
  return {
    id: `cs-${digest}`,
    conceptId: input.conceptId,
    requestId: input.requestId ?? `req-${digest}`,
    blockId: input.blockId,
    baseRevision: input.baseRevision,
    patch: input.patch,
    newEvidence,
    newRelations,
    status: 'pending',
    idempotencyKey,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

/** 用户编辑预览后重建 ChangeSet（保持 id，重算幂等键）。 */
export function rebuildChangeSet(
  changeSet: ChangeSet,
  patch: WikiPatch,
  newEvidence: Evidence[],
  newRelations: PendingRelation[]
): ChangeSet {
  const idempotencyKey = makeIdempotencyKey({
    conceptId: changeSet.conceptId,
    patch,
    newEvidence,
    newRelations,
  });
  return { ...changeSet, patch, newEvidence, newRelations, idempotencyKey };
}

/** 应用 WikiPatch：summary 覆盖、replaceSections 按 heading 替换、addSections 追加、别名去重。 */
export function applyWikiPatch(
  concept: Concept,
  patch: WikiPatch,
  options: ApplyWikiPatchOptions = {}
): Concept {
  const sections: WikiSection[] = concept.wiki.sections.map((section) => ({ ...section }));

  if (patch.replaceSections) {
    for (const replacement of patch.replaceSections) {
      const index = sections.findIndex((section) => section.heading === replacement.heading);
      if (index >= 0) sections[index] = { ...replacement };
      else sections.push({ ...replacement });
    }
  }

  if (patch.addSections) {
    for (const added of patch.addSections) {
      const index = sections.findIndex((section) => section.heading === added.heading);
      if (index >= 0) {
        if (sections[index].body !== added.body) {
          sections[index] = { ...sections[index], body: added.body };
        }
      } else {
        sections.push({ ...added });
      }
    }
  }

  const aliases = [...concept.aliases];
  if (patch.addAliases) {
    const seen = new Set(aliases.map((alias) => normalizeTerm(alias)));
    for (const alias of patch.addAliases) {
      const normalized = normalizeTerm(alias);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      aliases.push(alias);
    }
  }

  return {
    ...concept,
    aliases,
    wiki: {
      ...concept.wiki,
      summary: patch.summary !== undefined ? patch.summary : concept.wiki.summary,
      sections,
      revision: concept.wiki.revision + 1,
      updatedAt: options.now ?? new Date().toISOString(),
      updatedBy: options.updatedBy ?? 'user',
    },
  };
}

export function isSameRelation(
  a: { from: Id; to: Id; kind: Relation['kind'] },
  b: { from: Id; to: Id; kind: Relation['kind'] }
): boolean {
  if (a.kind !== b.kind) return false;
  if (a.from === b.from && a.to === b.to) return true;
  return a.kind === 'related' && a.from === b.to && a.to === b.from;
}

export function findExistingRelation(
  relations: Relation[],
  candidate: { from: Id; to: Id; kind: Relation['kind'] }
): Relation | undefined {
  return relations.find((relation) => isSameRelation(relation, candidate));
}

/**
 * 把待确认关系转成可写入的 Relation：
 * - 与已有关系同类别同端点（related 无向）→ 复用已有 id，合并 evidenceIds / manualReason
 * - 重复 pending 合并为一条
 * - 无变化时不返回写入项
 */
export function buildRelations(existing: Relation[], pending: PendingRelation[]): Relation[] {
  const working: Relation[] = existing.map((relation) => ({
    ...relation,
    evidenceIds: [...relation.evidenceIds],
  }));
  const writes = new Map<Id, Relation>();
  const usedIds = new Set(existing.map((relation) => relation.id));

  for (const item of pending) {
    if (!item.from || !item.to || item.from === item.to) continue;
    const found = working.find((relation) => isSameRelation(relation, item));

    if (found) {
      const mergedEvidence = Array.from(new Set([...found.evidenceIds, ...item.evidenceIds]));
      const nextReason = item.manualReason ?? found.manualReason;
      const changed =
        mergedEvidence.length !== found.evidenceIds.length ||
        nextReason !== found.manualReason;
      if (!changed) continue;
      const updated: Relation = {
        ...found,
        evidenceIds: mergedEvidence,
        manualReason: nextReason,
      };
      const index = working.findIndex((relation) => relation.id === found.id);
      if (index >= 0) working[index] = updated;
      writes.set(updated.id, updated);
      continue;
    }

    const evidenceIds = Array.from(new Set(item.evidenceIds));
    const baseId = `rel-user-${item.kind}-${stableHash(`${item.from}->${item.to}`)}`;
    let relationId = baseId;
    let suffix = 1;
    while (usedIds.has(relationId)) {
      relationId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(relationId);

    const relation: Relation = {
      id: relationId,
      from: item.from,
      to: item.to,
      kind: item.kind,
      evidenceIds,
      manualReason: item.manualReason,
      origin: 'user',
    };
    working.push(relation);
    writes.set(relation.id, relation);
  }

  return Array.from(writes.values());
}

/** 证据引文必须是所属 segment.text 的连续子串。 */
export function validateEvidence(evidenceList: Evidence[], sources: Source[]): void {
  const segments = new Map<Id, SourceSegment>();
  for (const source of sources) {
    for (const segment of source.segments) {
      segments.set(segment.id, segment);
    }
  }
  for (const evidence of evidenceList) {
    if (!evidence.id || !evidence.quote.trim()) {
      throw new Error(`证据 ${evidence.id || '（无 ID）'} 缺少引文`);
    }
    const segment = segments.get(evidence.segmentId);
    if (!segment) {
      throw new Error(`证据 ${evidence.id} 的来源片段 ${evidence.segmentId} 不存在`);
    }
    if (!segment.text.includes(evidence.quote)) {
      throw new Error(`证据 ${evidence.id} 的引文无法在原文片段中定位`);
    }
  }
}

function validateRelationEndpoints(pending: PendingRelation[], concepts: Concept[]): void {
  const ids = new Set(concepts.map((concept) => concept.id));
  for (const relation of pending) {
    if (!ids.has(relation.from) || !ids.has(relation.to)) {
      throw new Error(`关系端点概念不存在：${relation.from} → ${relation.to}`);
    }
  }
}

/**
 * 确认并原子提交 ChangeSet。
 * - 第二次确认同一变更：store 按 id / idempotencyKey 返回 applied=false，revision 不再增加
 * - 校验失败或 store 抛错时不会写入，调用方保留预览可重试
 */
export async function confirmChangeSet(store: Store, changeSet: ChangeSet): Promise<ConfirmResult> {
  if (changeSet.status === 'confirmed') {
    return {
      applied: false,
      concept: await store.getConcept(changeSet.conceptId),
      changeSet,
      relations: [],
    };
  }

  const current = await store.getConcept(changeSet.conceptId);
  if (!current) throw new Error(`概念不存在：${changeSet.conceptId}`);

  const [sources, concepts, existingRelations] = await Promise.all([
    store.getSources(),
    store.getConcepts(),
    store.getRelations(),
  ]);
  validateEvidence(changeSet.newEvidence, sources);
  validateRelationEndpoints(changeSet.newRelations, concepts);

  const now = new Date().toISOString();
  const nextConcept = applyWikiPatch(current, changeSet.patch, { updatedBy: 'user', now });
  const relationsToWrite = buildRelations(existingRelations, changeSet.newRelations);
  const pendingChangeSet: ChangeSet = { ...changeSet, status: 'pending' };
  const { applied } = await store.commitChangeSet(
    pendingChangeSet,
    nextConcept,
    changeSet.newEvidence,
    relationsToWrite
  );

  if (!applied) {
    const latest = (await store.getConcept(changeSet.conceptId)) ?? current;
    return { applied: false, concept: latest, changeSet, relations: [] };
  }

  const [latestConcept, persistedChangeSets] = await Promise.all([
    store.getConcept(changeSet.conceptId),
    store.getChangeSets(),
  ]);
  const persisted = persistedChangeSets.find((item) => item.id === changeSet.id);
  return {
    applied: true,
    concept: latestConcept ?? nextConcept,
    changeSet: persisted ?? {
      ...pendingChangeSet,
      status: 'confirmed',
      confirmedAt: now,
    },
    relations: relationsToWrite,
  };
}

export async function discardChangeSet(store: Store, changeSet: ChangeSet): Promise<ChangeSet> {
  if (changeSet.status === 'confirmed') return changeSet;
  const discarded: ChangeSet = { ...changeSet, status: 'discarded' };
  await store.putChangeSet(discarded);
  return discarded;
}
