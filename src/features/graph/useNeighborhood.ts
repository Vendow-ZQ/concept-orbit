// 一跳邻居计算、关系去重、筛选与「在哪用过」反查。
// 筛选只隐藏元素，不改动布局坐标；筛选状态按 store + conceptId 共享给图与关系列表。

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type {
  Concept,
  Evidence,
  Id,
  Relation,
  ResearchPage,
  Source,
  Store,
} from '../../contracts';
import { computeLayout, type LayoutResult } from './layout';
import { resolveEvidences } from './relationText';
import { useResolvedGraphStore } from './storeContext';
import { useGraphStoreData } from './useGraphData';
import type {
  EdgeDirection,
  GraphEdge,
  GraphNode,
  RelationFilter,
  UsageItem,
} from './types';

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function relationKey(relation: Relation): string {
  if (relation.kind === 'related') {
    const [a, b] =
      relation.from <= relation.to ? [relation.from, relation.to] : [relation.to, relation.from];
    return `related:${a}:${b}`;
  }
  return `${relation.kind}:${relation.from}:${relation.to}`;
}

/**
 * 同一语义关系（同类别同端点，related 忽略端点顺序）只保留一条；
 * 重复记录合并证据与手动理由。
 */
export function dedupeRelations(relations: Relation[]): Relation[] {
  const map = new Map<string, Relation>();
  for (const relation of relations) {
    const key = relationKey(relation);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...relation,
        evidenceIds: Array.from(new Set(relation.evidenceIds)),
      });
      continue;
    }
    const mergedEvidence = Array.from(new Set([...existing.evidenceIds, ...relation.evidenceIds]));
    map.set(key, {
      ...existing,
      evidenceIds: mergedEvidence,
      manualReason: existing.manualReason ?? relation.manualReason,
      origin: existing.origin === 'user' || relation.origin === 'user' ? 'user' : 'seed',
    });
  }
  return Array.from(map.values()).sort((a, b) => compare(a.id, b.id));
}

function pageEvidenceRefs(pages: ResearchPage[]): Map<Id, Array<{ pageId: Id; pageTitle: string }>> {
  const refs = new Map<Id, Array<{ pageId: Id; pageTitle: string }>>();
  const add = (evidenceId: Id, page: ResearchPage) => {
    const list = refs.get(evidenceId) ?? [];
    if (!list.some((item) => item.pageId === page.id)) {
      list.push({ pageId: page.id, pageTitle: page.title });
    }
    refs.set(evidenceId, list);
  };
  for (const page of pages) {
    for (const block of page.blocks) {
      for (const evidenceId of block.evidenceIds) add(evidenceId, page);
      if (block.kind === 'compare') {
        for (const row of block.rows) {
          for (const evidenceId of row.evidenceIds) add(evidenceId, page);
        }
      }
    }
  }
  return refs;
}

/**
 * 「在哪用过」：按引用该概念的证据（关系证据 + 概念嵌入块的证据）反查来源与页面。
 */
export function computeUsages(
  conceptId: Id,
  dedupedRelations: Relation[],
  evidences: Evidence[],
  sources: Source[],
  pages: ResearchPage[]
): UsageItem[] {
  const evidenceIds: Id[] = [];
  const seen = new Set<Id>();
  const addId = (id: Id) => {
    if (seen.has(id)) return;
    seen.add(id);
    evidenceIds.push(id);
  };

  for (const relation of dedupedRelations) {
    if (relation.from !== conceptId && relation.to !== conceptId) continue;
    for (const evidenceId of relation.evidenceIds) addId(evidenceId);
  }
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.kind === 'conceptEmbed' && block.conceptId === conceptId) {
        for (const evidenceId of block.evidenceIds) addId(evidenceId);
      }
    }
  }

  const resolved = resolveEvidences(evidenceIds, evidences, sources);
  const refs = pageEvidenceRefs(pages);
  const items: UsageItem[] = resolved.map((item) => {
    const pageRefs = refs.get(item.id) ?? [];
    return {
      evidenceId: item.id,
      quote: item.quote,
      course: item.course,
      sourceId: item.sourceId,
      sourceTitle: item.sourceTitle,
      segmentId: item.segmentId,
      segmentLabel: item.segmentLabel,
      pageIds: pageRefs.map((ref) => ref.pageId),
      pageTitles: pageRefs.map((ref) => ref.pageTitle),
      missing: item.missing,
    };
  });

  return items.sort((a, b) => {
    const missingDiff = Number(a.missing) - Number(b.missing);
    if (missingDiff !== 0) return missingDiff;
    return (
      compare(a.course, b.course) ||
      compare(a.sourceTitle, b.sourceTitle) ||
      compare(a.segmentLabel, b.segmentLabel) ||
      compare(a.evidenceId, b.evidenceId)
    );
  });
}

export interface NeighborhoodComputation {
  center: Concept | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
  visibleNodes: GraphNode[];
  visibleEdges: GraphEdge[];
  layout: LayoutResult | null;
  usages: UsageItem[];
  conceptNames: Record<Id, string>;
}

export function computeNeighborhood(
  conceptId: Id,
  concepts: Concept[],
  relations: Relation[],
  evidences: Evidence[],
  sources: Source[],
  pages: ResearchPage[],
  filter: RelationFilter
): NeighborhoodComputation {
  const conceptMap = new Map(concepts.map((concept) => [concept.id, concept]));
  const conceptNames: Record<Id, string> = {};
  for (const concept of concepts) conceptNames[concept.id] = concept.name;

  const center = conceptMap.get(conceptId) ?? null;
  if (!center) {
    return {
      center: null,
      nodes: [],
      edges: [],
      visibleNodes: [],
      visibleEdges: [],
      layout: null,
      usages: [],
      conceptNames,
    };
  }

  const deduped = dedupeRelations(relations);
  const neighborIds = new Set<Id>();

  // 第一遍：找到所有与中心直接相连且邻居概念存在的边，确定一跳邻居集合
  const incident: Relation[] = [];
  for (const relation of deduped) {
    if (relation.from === relation.to) continue;
    const touchesCenter = relation.from === conceptId || relation.to === conceptId;
    if (!touchesCenter) continue;
    const otherId = relation.from === conceptId ? relation.to : relation.from;
    if (!conceptMap.has(otherId)) continue;
    neighborIds.add(otherId);
    incident.push(relation);
  }

  const nodeIds = new Set<Id>([conceptId, ...neighborIds]);

  // 第二遍：一跳子图（中心 + 邻居，以及它们之间的关系，含邻居之间的边）
  const edges: GraphEdge[] = [];
  for (const relation of deduped) {
    if (relation.from === relation.to) continue;
    if (!nodeIds.has(relation.from) || !nodeIds.has(relation.to)) continue;
    const touchesCenter = relation.from === conceptId || relation.to === conceptId;
    if (!touchesCenter && !(neighborIds.has(relation.from) && neighborIds.has(relation.to))) {
      continue;
    }
    let direction: EdgeDirection;
    if (relation.kind === 'related') direction = 'undirected';
    else if (relation.from === conceptId) direction = 'outgoing';
    else if (relation.to === conceptId) direction = 'incoming';
    else direction = 'lateral';

    edges.push({
      id: relation.id,
      relationId: relation.id,
      from: relation.from,
      to: relation.to,
      kind: relation.kind,
      evidenceIds: relation.evidenceIds,
      manualReason: relation.manualReason,
      origin: relation.origin,
      direction,
    });
  }
  edges.sort((a, b) => compare(a.id, b.id));

  const degree = new Map<Id, number>();
  for (const edge of edges) {
    degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
    degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
  }

  const layout = computeLayout({
    centerId: conceptId,
    nodes: Array.from(nodeIds).map((id) => ({
      id,
      name: conceptMap.get(id)?.name ?? id,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      from: edge.from,
      to: edge.to,
      kind: edge.kind,
    })),
  });

  const nodes: GraphNode[] = layout.nodes.map((layoutNode) => {
    const concept = conceptMap.get(layoutNode.id);
    return {
      id: layoutNode.id,
      name: concept?.name ?? layoutNode.name,
      aliases: concept?.aliases ?? [],
      isCenter: layoutNode.isCenter,
      x: layoutNode.x,
      y: layoutNode.y,
      radius: layoutNode.radius,
      zone: layoutNode.zone,
      degree: degree.get(layoutNode.id) ?? 0,
    };
  });

  let visibleEdges: GraphEdge[];
  let visibleNodes: GraphNode[];
  if (filter === 'all') {
    visibleEdges = edges;
    visibleNodes = nodes;
  } else {
    visibleEdges = edges.filter((edge) => edge.kind === filter);
    const visibleIds = new Set<Id>([conceptId]);
    for (const edge of visibleEdges) {
      visibleIds.add(edge.from);
      visibleIds.add(edge.to);
    }
    visibleNodes = nodes.filter((node) => visibleIds.has(node.id));
  }

  return {
    center,
    nodes,
    edges,
    visibleNodes,
    visibleEdges,
    layout,
    usages: computeUsages(conceptId, deduped, evidences, sources, pages),
    conceptNames,
  };
}

// ---- 筛选共享状态：同一 store 下同一 conceptId 的图与列表保持一致 ----

interface FilterBucket {
  values: Map<Id, RelationFilter>;
  listeners: Set<() => void>;
}

const filterBuckets = new WeakMap<Store, FilterBucket>();

function getBucket(store: Store): FilterBucket {
  let bucket = filterBuckets.get(store);
  if (!bucket) {
    bucket = { values: new Map(), listeners: new Set() };
    filterBuckets.set(store, bucket);
  }
  return bucket;
}

export function getSharedFilter(store: Store | null, conceptId: Id): RelationFilter {
  if (!store) return 'all';
  return getBucket(store).values.get(conceptId) ?? 'all';
}

export function setSharedFilter(
  store: Store | null,
  conceptId: Id,
  filter: RelationFilter
): void {
  if (!store) return;
  const bucket = getBucket(store);
  if ((bucket.values.get(conceptId) ?? 'all') === filter) return;
  bucket.values.set(conceptId, filter);
  for (const listener of bucket.listeners) listener();
}

function subscribeFilter(store: Store | null, listener: () => void): () => void {
  if (!store) return () => undefined;
  const bucket = getBucket(store);
  bucket.listeners.add(listener);
  return () => {
    bucket.listeners.delete(listener);
  };
}

export interface NeighborhoodResult extends NeighborhoodComputation {
  conceptId: Id;
  status: 'loading' | 'ready' | 'missing' | 'error';
  error: string | null;
  filter: RelationFilter;
  setFilter: (filter: RelationFilter) => void;
  setFilterFor: (targetConceptId: Id, filter: RelationFilter) => void;
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  sources: Source[];
  pages: ResearchPage[];
}

export function useNeighborhood(conceptId: Id, storeOverride?: Store): NeighborhoodResult {
  const store = useResolvedGraphStore(storeOverride);
  const { data, loading, error } = useGraphStoreData(store);

  const subscribe = useCallback((listener: () => void) => subscribeFilter(store, listener), [store]);
  const getSnapshot = useCallback(() => getSharedFilter(store, conceptId), [store, conceptId]);
  const getServerSnapshot = useCallback((): RelationFilter => 'all', []);
  const filter = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setFilterFor = useCallback(
    (targetConceptId: Id, next: RelationFilter) => {
      setSharedFilter(store, targetConceptId, next);
    },
    [store]
  );
  const setFilter = useCallback(
    (next: RelationFilter) => {
      setSharedFilter(store, conceptId, next);
    },
    [store, conceptId]
  );

  const computation = useMemo(
    () =>
      computeNeighborhood(
        conceptId,
        data.concepts,
        data.relations,
        data.evidences,
        data.sources,
        data.pages,
        filter
      ),
    [conceptId, data, filter]
  );

  let status: NeighborhoodResult['status'];
  if (loading) status = 'loading';
  else if (error) status = 'error';
  else if (!computation.center) status = 'missing';
  else status = 'ready';

  return {
    ...computation,
    conceptId,
    status,
    error,
    filter,
    setFilter,
    setFilterFor,
    concepts: data.concepts,
    relations: data.relations,
    evidences: data.evidences,
    sources: data.sources,
    pages: data.pages,
  };
}
