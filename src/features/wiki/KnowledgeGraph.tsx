// 全局知识图谱（Obsidian 风格）：确定性力导向布局、搜索、关系筛选、缩放平移与节点跳转。
import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Concept, ConceptGroup, Id, Relation, RelationKind, Store } from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface KnowledgeGraphViewProps {
  store?: Store;
  ready?: boolean;
}

interface GraphNode {
  concept: Concept;
  x: number;
  y: number;
  degree: number;
}

const WIDTH = 1200;
const HEIGHT = 760;

const GROUP_LABEL: Record<ConceptGroup, string> = {
  foundation: '基础',
  attention: '注意力',
  architecture: '架构',
  generation: '生成',
  training: '训练',
};

const RELATION_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

const RELATION_COLOR: Record<RelationKind, string> = {
  prereq: '#0e7c86',
  applies: '#d97706',
  related: '#94a3b8',
};

function computeForceLayout(concepts: Concept[], relations: Relation[]): Map<Id, { x: number; y: number }> {
  const n = concepts.length;
  const positions = new Map<Id, { x: number; y: number }>();
  if (n === 0) return positions;

  const nodes = concepts.map((concept, index) => {
    const angle = (index / n) * Math.PI * 2;
    const ring = 260 + (index % 4) * 48;
    return {
      id: concept.id,
      x: WIDTH / 2 + Math.cos(angle) * ring,
      y: HEIGHT / 2 + Math.sin(angle) * ring,
    };
  });
  const indexById = new Map(nodes.map((node, index) => [node.id, index]));
  const edges = relations
    .map((relation) => ({
      from: indexById.get(relation.from),
      to: indexById.get(relation.to),
      kind: relation.kind,
    }))
    .filter((edge): edge is { from: number; to: number; kind: RelationKind } =>
      edge.from !== undefined && edge.to !== undefined
    );

  const iterations = 200;
  for (let step = 0; step < iterations; step++) {
    const cooling = 1 - step / iterations;
    const fx = new Array<number>(n).fill(0);
    const fy = new Array<number>(n).fill(0);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dist2 = dx * dx + dy * dy + 120;
        const force = (22000 / dist2) * cooling;
        const dist = Math.sqrt(dist2);
        const ux = dx / dist;
        const uy = dy / dist;
        fx[i] += ux * force;
        fy[i] += uy * force;
        fx[j] -= ux * force;
        fy[j] -= uy * force;
      }
    }

    for (const edge of edges) {
      const a = nodes[edge.from];
      const b = nodes[edge.to];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.001;
      const target = edge.kind === 'related' ? 210 : 175;
      const spring = (dist - target) * 0.011 * cooling;
      const ux = dx / dist;
      const uy = dy / dist;
      fx[edge.from] += ux * spring;
      fy[edge.from] += uy * spring;
      fx[edge.to] -= ux * spring;
      fy[edge.to] -= uy * spring;
    }

    for (let i = 0; i < n; i++) {
      fx[i] += (WIDTH / 2 - nodes[i].x) * 0.003 * cooling;
      fy[i] += (HEIGHT / 2 - nodes[i].y) * 0.003 * cooling;
      nodes[i].x = Math.min(WIDTH - 80, Math.max(80, nodes[i].x + fx[i]));
      nodes[i].y = Math.min(HEIGHT - 60, Math.max(60, nodes[i].y + fy[i]));
    }
  }

  // 归一化到画布安全区，避免节点挤在中心
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min((WIDTH - 190) / spanX, (HEIGHT - 150) / spanY, 1.2);
  const offsetX = WIDTH / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = HEIGHT / 2 - ((minY + maxY) / 2) * scale;

  for (const node of nodes) {
    positions.set(node.id, {
      x: node.x * scale + offsetX,
      y: node.y * scale + offsetY,
    });
  }
  return positions;
}

function KnowledgeGraphInner() {
  const { store, ready } = useWikiStore();
  const { openConcept } = useNavigation();
  const query = useStoreQuery<{ concepts: Concept[]; relations: Relation[] }>(
    async () => {
      const [concepts, relations] = await Promise.all([
        store.getConcepts(),
        store.getRelations(),
      ]);
      return { concepts, relations };
    },
    [store],
    { concepts: [] as Concept[], relations: [] as Relation[] }
  );

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<RelationKind | 'all'>('all');
  const [hoveredId, setHoveredId] = useState<Id | null>(null);
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const { concepts, relations } = query.data;

  const layout = useMemo(() => computeForceLayout(concepts, relations), [concepts, relations]);
  const degreeById = useMemo(() => {
    const map = new Map<Id, number>();
    for (const relation of relations) {
      map.set(relation.from, (map.get(relation.from) ?? 0) + 1);
      map.set(relation.to, (map.get(relation.to) ?? 0) + 1);
    }
    return map;
  }, [relations]);

  const nodes: GraphNode[] = useMemo(
    () =>
      concepts.map((concept) => {
        const pos = layout.get(concept.id) ?? { x: WIDTH / 2, y: HEIGHT / 2 };
        return { concept, x: pos.x, y: pos.y, degree: degreeById.get(concept.id) ?? 0 };
      }),
    [concepts, layout, degreeById]
  );

  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.concept.id, node])), [nodes]);

  const visibleRelations = useMemo(
    () => relations.filter((relation) => kindFilter === 'all' || relation.kind === kindFilter),
    [relations, kindFilter]
  );

  const normalizedSearch = search.trim().toLowerCase();
  const matchedIds = useMemo(() => {
    if (!normalizedSearch) return new Set<Id>();
    return new Set(
      concepts
        .filter((concept) => {
          const haystack = [
            concept.name,
            ...concept.aliases,
            concept.wiki.summary,
            concept.group ? GROUP_LABEL[concept.group] : '',
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(normalizedSearch);
        })
        .map((concept) => concept.id)
    );
  }, [concepts, normalizedSearch]);

  const activeId = hoveredId ?? selectedId;
  const activeNode = activeId ? nodeById.get(activeId) : undefined;

  const neighborIds = useMemo(() => {
    if (!activeId) return new Set<Id>();
    const set = new Set<Id>();
    for (const relation of visibleRelations) {
      if (relation.from === activeId) set.add(relation.to);
      if (relation.to === activeId) set.add(relation.from);
    }
    return set;
  }, [activeId, visibleRelations]);

  const isDimmed = (conceptId: Id): boolean => {
    if (normalizedSearch && !matchedIds.has(conceptId)) return true;
    if (activeId && conceptId !== activeId && !neighborIds.has(conceptId)) return true;
    return false;
  };

  const isEdgeActive = (relation: Relation): boolean => {
    if (!activeId) return true;
    return relation.from === activeId || relation.to === activeId;
  };

  const openNode = (conceptId: Id): void => {
    openConcept(conceptId);
  };

  const onBackgroundPointerDown = (event: ReactPointerEvent<SVGRectElement>): void => {
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: transform.x,
      originY: transform.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<SVGRectElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setTransform((previous) => ({
      ...previous,
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    }));
  };

  const endDrag = (): void => {
    dragRef.current = null;
  };

  if (!ready || (query.loading && concepts.length === 0)) {
    return (
      <div className="kg-view kg-view--state">
        <p className="wiki-muted">正在构建知识图谱…</p>
      </div>
    );
  }

  return (
    <div className="kg-view">
      <header className="kg-header">
        <div>
          <p className="wiki-eyebrow">知识图谱</p>
          <h1>概念之间的连接</h1>
          <p className="wiki-muted kg-subtitle">
            {concepts.length} 个概念 · {relations.length} 条关系 · 点击节点进入 Notion 风格词条
          </p>
        </div>
        <div className="kg-header__controls">
          <label className="kg-search">
            <span className="sr-only">搜索概念</span>
            <input
              type="search"
              placeholder="搜索概念、别名或摘要…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="kg-filters" role="group" aria-label="关系筛选">
            {(['all', 'prereq', 'applies', 'related'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`kg-filter${kindFilter === kind ? ' kg-filter--active' : ''}`}
                aria-pressed={kindFilter === kind}
                onClick={() => setKindFilter(kind)}
              >
                {kind === 'all' ? '全部' : RELATION_LABEL[kind]}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="kg-layout">
        <div className="kg-canvas">
          <div className="kg-toolbar">
            <button
              type="button"
              className="kg-zoom-btn"
              aria-label="放大"
              onClick={() => setTransform((t) => ({ ...t, k: Math.min(2.2, t.k * 1.15) }))}
            >
              +
            </button>
            <button
              type="button"
              className="kg-zoom-btn"
              aria-label="缩小"
              onClick={() => setTransform((t) => ({ ...t, k: Math.max(0.6, t.k / 1.15) }))}
            >
              −
            </button>
            <button
              type="button"
              className="kg-zoom-btn kg-zoom-btn--reset"
              onClick={() => setTransform({ x: 0, y: 0, k: 1 })}
            >
              重置
            </button>
          </div>

          <svg
            className="kg-svg"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label="概念知识图谱"
            onWheel={(event) => {
              const factor = event.deltaY < 0 ? 1.08 : 0.92;
              setTransform((t) => ({ ...t, k: Math.min(2.2, Math.max(0.6, t.k * factor)) }));
            }}
          >
            <defs>
              {(['prereq', 'applies'] as const).map((kind) => (
                <marker
                  key={kind}
                  id={`kg-arrow-${kind}`}
                  viewBox="0 0 10 10"
                  refX="26"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={RELATION_COLOR[kind]} />
                </marker>
              ))}
            </defs>
            <rect
              className="kg-bg"
              x={0}
              y={0}
              width={WIDTH}
              height={HEIGHT}
              onPointerDown={onBackgroundPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
              {visibleRelations.map((relation) => {
                const from = nodeById.get(relation.from);
                const to = nodeById.get(relation.to);
                if (!from || !to) return null;
                const active = isEdgeActive(relation);
                const dimmed = Boolean(activeId) && !active;
                return (
                  <line
                    key={relation.id}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={RELATION_COLOR[relation.kind]}
                    strokeWidth={active && activeId ? 2.4 : 1.4}
                    strokeOpacity={dimmed ? 0.12 : 0.6}
                    strokeDasharray={relation.kind === 'related' ? '6 6' : undefined}
                    markerEnd={
                      relation.kind === 'related' ? undefined : `url(#kg-arrow-${relation.kind})`
                    }
                  />
                );
              })}

              {nodes.map((node) => {
                const dimmed = isDimmed(node.concept.id);
                const active = activeId === node.concept.id;
                const radius = 10 + Math.min(node.degree, 8) * 1.4;
                const group = node.concept.group ?? 'foundation';
                return (
                  <g
                    key={node.concept.id}
                    className={`kg-node kg-node--${group}${active ? ' kg-node--active' : ''}${dimmed ? ' kg-node--dimmed' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.concept.name}：${node.concept.wiki.summary}`}
                    transform={`translate(${node.x} ${node.y})`}
                    onMouseEnter={() => setHoveredId(node.concept.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onFocus={() => setHoveredId(node.concept.id)}
                    onBlur={() => setHoveredId(null)}
                    onClick={() => {
                      setSelectedId(node.concept.id);
                      openNode(node.concept.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openNode(node.concept.id);
                      }
                    }}
                  >
                    <circle r={radius + 7} className="kg-node__halo" />
                    <circle r={radius} className="kg-node__dot" />
                    {node.concept.icon ? (
                      <text y={4} textAnchor="middle" className="kg-node__icon">
                        {node.concept.icon}
                      </text>
                    ) : null}
                    <text
                      y={radius + 19}
                      textAnchor="middle"
                      className="kg-node__label"
                    >
                      {node.concept.name}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          <div className="kg-legend">
            <div className="kg-legend__group">
              <span className="kg-legend__title">概念分组</span>
              {Object.entries(GROUP_LABEL).map(([group, label]) => (
                <span key={group} className="kg-legend__item">
                  <i className={`kg-legend__dot kg-legend__dot--${group}`} />
                  {label}
                </span>
              ))}
            </div>
            <div className="kg-legend__group">
              <span className="kg-legend__title">关系</span>
              {Object.entries(RELATION_LABEL).map(([kind, label]) => (
                <span key={kind} className="kg-legend__item">
                  <i
                    className="kg-legend__line"
                    style={{ backgroundColor: RELATION_COLOR[kind as RelationKind] }}
                  />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <aside className="kg-side" aria-label="图谱信息">
          {activeNode ? (
            <div className="kg-side__card">
              <span className="kg-side__eyebrow">
                {activeNode.concept.group ? GROUP_LABEL[activeNode.concept.group] : '概念'} ·{' '}
                {activeNode.degree} 条关系
              </span>
              <h2>
                {activeNode.concept.icon ? (
                  <span className="kg-side__icon">{activeNode.concept.icon}</span>
                ) : null}
                {activeNode.concept.name}
              </h2>
              <p>{activeNode.concept.wiki.summary}</p>
              {activeNode.concept.aliases.length > 0 ? (
                <p className="wiki-muted wiki-small">
                  别名：{activeNode.concept.aliases.join(' / ')}
                </p>
              ) : null}
              <button
                type="button"
                className="wiki-btn wiki-btn--primary"
                onClick={() => openNode(activeNode.concept.id)}
              >
                打开词条
              </button>
            </div>
          ) : (
            <div className="kg-side__card kg-side__card--hint">
              <h2>如何探索</h2>
              <ul>
                <li>悬停或聚焦节点，高亮它的一跳关系。</li>
                <li>点击节点进入 Notion 风格词条页。</li>
                <li>拖动空白区域平移，滚轮或按钮缩放。</li>
                <li>用搜索与关系筛选快速定位概念。</li>
              </ul>
            </div>
          )}

          <div className="kg-side__card">
            <h3>全部概念（{concepts.length}）</h3>
            <ul className="kg-side__list">
              {concepts
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
                .map((concept) => (
                  <li key={concept.id}>
                    <button
                      type="button"
                      className={`kg-side__link${
                        normalizedSearch && !matchedIds.has(concept.id) ? ' kg-side__link--dim' : ''
                      }`}
                      onClick={() => openConcept(concept.id)}
                      onMouseEnter={() => setHoveredId(concept.id)}
                      onMouseLeave={() => setHoveredId(null)}
                    >
                      {concept.icon ? (
                        <span className="kg-side__link-icon">{concept.icon}</span>
                      ) : null}
                      {concept.name}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function KnowledgeGraphView(props: KnowledgeGraphViewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <KnowledgeGraphInner />
    </WikiStoreBoundary>
  );
}
