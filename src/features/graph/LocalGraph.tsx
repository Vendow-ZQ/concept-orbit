// 一跳局部图：SVG 渲染、类别着色、箭头、筛选、平移缩放、键盘与焦点返回。

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import type { Id, RelationKind, Store } from '../../contracts';
import { RELATION_COLORS, RELATION_FILTERS, RELATION_KIND_LABEL } from './colors';
import { EdgeEvidence } from './EdgeEvidence';
import { computeEdgeGeometry } from './layout';
import { resolveEvidences } from './relationText';
import { useNeighborhood } from './useNeighborhood';
import type { GraphEdge, GraphNode, RelationFilter } from './types';
import './graph.css';

const MAX_GRAPH_NODES = 8;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_STEP = 1.2;

interface ViewState {
  scale: number;
  tx: number;
  ty: number;
}

const DEFAULT_VIEW: ViewState = { scale: 1, tx: 0, ty: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function zoomView(prev: ViewState, factor: number, point: { x: number; y: number }): ViewState {
  const nextScale = clamp(prev.scale * factor, ZOOM_MIN, ZOOM_MAX);
  const applied = nextScale / prev.scale;
  return {
    scale: nextScale,
    tx: point.x - (point.x - prev.tx) * applied,
    ty: point.y - (point.y - prev.ty) * applied,
  };
}

export interface LocalGraphProps {
  conceptId: Id;
  onOpenConcept: (conceptId: Id) => void;
  onOpenEvidence: (evidenceId: Id, from?: 'research' | 'graph' | 'wiki') => void;
  store?: Store;
  className?: string;
  /** 可选受控筛选；不传时与同概念的关系列表共享筛选状态 */
  filter?: RelationFilter;
  onFilterChange?: (filter: RelationFilter) => void;
}

export function LocalGraph({
  conceptId,
  onOpenConcept,
  onOpenEvidence,
  store,
  className,
  filter: filterProp,
  onFilterChange,
}: LocalGraphProps) {
  const rawId = useId();
  const uid = useMemo(() => rawId.replace(/[^a-zA-Z0-9_-]/g, ''), [rawId]);

  const [focusCenterId, setFocusCenterId] = useState<Id>(conceptId);
  const [history, setHistory] = useState<Array<{ centerId: Id; filter: RelationFilter }>>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<Id | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<Id | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<Id | null>(null);
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const lastPropRef = useRef<Id>(conceptId);
  const pendingPropRef = useRef<Id | null>(null);

  const neighborhood = useNeighborhood(focusCenterId, store);
  const filter = filterProp ?? neighborhood.filter;
  const setFilterFor = neighborhood.setFilterFor;

  // 父级外部切换概念时同步；若变化来自本图点击（pendingPropRef），保留焦点历史
  useEffect(() => {
    if (conceptId === lastPropRef.current) return;
    lastPropRef.current = conceptId;
    if (pendingPropRef.current === conceptId) {
      pendingPropRef.current = null;
      return;
    }
    setFocusCenterId(conceptId);
    setHistory([]);
    setSelectedEdgeId(null);
    setActiveNodeId(null);
    setHoveredEdgeId(null);
    setView(DEFAULT_VIEW);
  }, [conceptId]);

  // Esc 关闭边证据卡片
  useEffect(() => {
    if (!selectedEdgeId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedEdgeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEdgeId]);

  const layout = neighborhood.layout;

  // 滚轮缩放（非 passive 监听以便阻止页面滚动）
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !layout) return;
    const center = {
      x: layout.bounds.minX + layout.bounds.width / 2,
      y: layout.bounds.minY + layout.bounds.height / 2,
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
      setView((prev) => zoomView(prev, factor, center));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [layout]);

  // 筛选后若当前选中的边被隐藏，关闭证据卡片
  useEffect(() => {
    if (!selectedEdgeId) return;
    if (!neighborhood.visibleEdges.some((edge) => edge.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [selectedEdgeId, neighborhood.visibleEdges]);

  const displayData = useMemo(() => {
    const visibleNodes = neighborhood.visibleNodes;
    const visibleEdges = neighborhood.visibleEdges;
    let displayNodes = visibleNodes;
    let overflow = 0;
    if (visibleNodes.length > MAX_GRAPH_NODES) {
      const centerNode = visibleNodes.find((node) => node.isCenter);
      const others = visibleNodes.filter((node) => !node.isCenter).slice(0, MAX_GRAPH_NODES - 1);
      displayNodes = centerNode ? [centerNode, ...others] : others;
      overflow = visibleNodes.length - displayNodes.length;
    }
    const displayIds = new Set(displayNodes.map((node) => node.id));
    const displayEdges = visibleEdges.filter(
      (edge) => displayIds.has(edge.from) && displayIds.has(edge.to)
    );
    return { displayNodes, displayEdges, overflow };
  }, [neighborhood.visibleNodes, neighborhood.visibleEdges]);

  const edgeGeometry = useMemo(() => {
    const map = new Map<Id, ReturnType<typeof computeEdgeGeometry>>();
    for (const edge of displayData.displayEdges) {
      map.set(edge.id, computeEdgeGeometry(edge, neighborhood.nodes, focusCenterId));
    }
    return map;
  }, [displayData.displayEdges, neighborhood.nodes, focusCenterId]);

  const adjacentEdgeIds = useMemo(() => {
    const set = new Set<Id>();
    if (!activeNodeId) return set;
    for (const edge of displayData.displayEdges) {
      if (edge.from === activeNodeId || edge.to === activeNodeId) set.add(edge.id);
    }
    return set;
  }, [activeNodeId, displayData.displayEdges]);

  const selectedEdge = useMemo(
    () =>
      selectedEdgeId
        ? neighborhood.visibleEdges.find((edge) => edge.id === selectedEdgeId) ?? null
        : null,
    [selectedEdgeId, neighborhood.visibleEdges]
  );
  const selectedEvidences = useMemo(
    () =>
      selectedEdge
        ? resolveEvidences(selectedEdge.evidenceIds, neighborhood.evidences, neighborhood.sources)
        : [],
    [selectedEdge, neighborhood.evidences, neighborhood.sources]
  );

  const applyFilter = useCallback(
    (targetConceptId: Id, next: RelationFilter) => {
      if (filterProp === undefined) {
        setFilterFor(targetConceptId, next);
      } else if (next !== filterProp && onFilterChange) {
        onFilterChange(next);
      }
    },
    [filterProp, onFilterChange, setFilterFor]
  );

  const handleFilterClick = (next: RelationFilter) => {
    if (next === filter) return;
    applyFilter(focusCenterId, next);
  };

  const switchCenter = (targetId: Id) => {
    if (targetId === focusCenterId) return;
    setHistory((prev) => [...prev, { centerId: focusCenterId, filter }]);
    setFocusCenterId(targetId);
    setSelectedEdgeId(null);
    setActiveNodeId(null);
    setHoveredEdgeId(null);
    setView(DEFAULT_VIEW);
    applyFilter(targetId, filter);
    pendingPropRef.current = targetId;
    onOpenConcept(targetId);
  };

  const handleBack = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((items) => items.slice(0, -1));
    setFocusCenterId(prev.centerId);
    setSelectedEdgeId(null);
    setActiveNodeId(null);
    setHoveredEdgeId(null);
    setView(DEFAULT_VIEW);
    applyFilter(prev.centerId, prev.filter);
    pendingPropRef.current = prev.centerId;
    onOpenConcept(prev.centerId);
  };

  const handleNodeKeyDown = (event: ReactKeyboardEvent<SVGGElement>, node: GraphNode) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!node.isCenter) switchCenter(node.id);
    }
  };

  const handleEdgeKeyDown = (event: ReactKeyboardEvent<SVGGElement>, edge: GraphEdge) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedEdgeId(edge.id);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('[data-graph-interactive="true"]')) {
      return;
    }
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !layout) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const ratio =
      rect.width > 0 && rect.height > 0
        ? Math.min(rect.width / layout.width, rect.height / layout.height)
        : 1;
    const dx = (event.clientX - drag.x) / (ratio || 1);
    const dy = (event.clientY - drag.y) / (ratio || 1);
    dragRef.current = { pointerId: drag.pointerId, x: event.clientX, y: event.clientY };
    setView((prev) => ({ ...prev, tx: prev.tx + dx, ty: prev.ty + dy }));
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      if (typeof event.currentTarget.releasePointerCapture === 'function') {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  if (neighborhood.status === 'loading') {
    return (
      <div className={`graph-panel ${className ?? ''}`.trim()}>
        <div className="graph-state">局部图加载中…</div>
      </div>
    );
  }

  if (neighborhood.status === 'error') {
    return (
      <div className={`graph-panel ${className ?? ''}`.trim()}>
        <div className="graph-state graph-state--error">
          局部图加载失败：{neighborhood.error ?? '未知错误'}
        </div>
      </div>
    );
  }

  if (neighborhood.status === 'missing' || !neighborhood.center || !layout) {
    return (
      <div className={`graph-panel ${className ?? ''}`.trim()}>
        <div className="graph-state">
          未找到概念 <span className="mono">{focusCenterId}</span>，无法展开局部图。
        </div>
      </div>
    );
  }

  const centerConcept = neighborhood.center;
  const zoomCenter = {
    x: layout.bounds.minX + layout.bounds.width / 2,
    y: layout.bounds.minY + layout.bounds.height / 2,
  };

  return (
    <div className={`graph-panel ${className ?? ''}`.trim()} data-graph-center={focusCenterId}>
      <div className="graph-toolbar">
        <div className="graph-filters" role="group" aria-label="关系筛选">
          {RELATION_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              className="graph-filter-btn"
              aria-pressed={filter === item.value}
              onClick={() => handleFilterClick(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="graph-actions">
          {history.length > 0 ? (
            <button type="button" className="graph-btn graph-btn--back" onClick={handleBack}>
              返回
            </button>
          ) : null}
          <button
            type="button"
            className="graph-btn"
            aria-label="放大局部图"
            onClick={() => setView((prev) => zoomView(prev, ZOOM_STEP, zoomCenter))}
          >
            ＋
          </button>
          <button
            type="button"
            className="graph-btn"
            aria-label="缩小局部图"
            onClick={() => setView((prev) => zoomView(prev, 1 / ZOOM_STEP, zoomCenter))}
          >
            －
          </button>
          <button type="button" className="graph-btn" onClick={() => setView(DEFAULT_VIEW)}>
            适应视图
          </button>
        </div>
      </div>

      <div className="graph-legend" aria-hidden="true">
        {(Object.keys(RELATION_KIND_LABEL) as RelationKind[]).map((kind) => (
          <span key={kind} className="graph-legend__item">
            <span
              className="graph-legend__dot"
              style={{ backgroundColor: RELATION_COLORS[kind] }}
            />
            {RELATION_KIND_LABEL[kind]}
          </span>
        ))}
        <span className="graph-legend__hint">箭头：基础 → 依赖 · 概念 → 方法；相关无向</span>
      </div>

      <div className="graph-canvas">
        <svg
          ref={svgRef}
          className="graph-svg"
          viewBox={layout.viewBox}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label={`以 ${centerConcept.name} 为中心的局部关系图`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <defs>
            {(['prereq', 'applies'] as RelationKind[]).map((kind) => (
              <marker
                key={kind}
                id={`${uid}-arrow-${kind}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill={RELATION_COLORS[kind]} />
              </marker>
            ))}
          </defs>

          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
            <g className="graph-edges">
              {displayData.displayEdges.map((edge) => {
                const geometry = edgeGeometry.get(edge.id);
                if (!geometry) return null;
                const color = RELATION_COLORS[edge.kind];
                const fromName = neighborhood.conceptNames[edge.from] ?? edge.from;
                const toName = neighborhood.conceptNames[edge.to] ?? edge.to;
                const arrow = edge.kind === 'related' ? '↔' : '→';
                const isSelected = selectedEdgeId === edge.id;
                const isHovered = hoveredEdgeId === edge.id;
                const isAdjacent = adjacentEdgeIds.has(edge.id);
                const isDim = Boolean(activeNodeId) && !isAdjacent;
                const classes = ['graph-edge'];
                if (isSelected) classes.push('graph-edge--selected');
                if (isHovered) classes.push('graph-edge--hovered');
                if (isAdjacent) classes.push('graph-edge--adjacent');
                if (isDim) classes.push('graph-edge--dim');
                return (
                  <g
                    key={edge.id}
                    className={classes.join(' ')}
                    data-edge-id={edge.id}
                    data-kind={edge.kind}
                    data-graph-interactive="true"
                    role="button"
                    tabIndex={0}
                    aria-label={`关系 ${fromName} ${arrow} ${toName}，${RELATION_KIND_LABEL[edge.kind]}，查看证据`}
                    onClick={() => setSelectedEdgeId(edge.id)}
                    onKeyDown={(event) => handleEdgeKeyDown(event, edge)}
                    onPointerEnter={() => setHoveredEdgeId(edge.id)}
                    onPointerLeave={() =>
                      setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))
                    }
                    onFocus={() => setHoveredEdgeId(edge.id)}
                    onBlur={() => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))}
                  >
                    <path className="graph-edge__hit" d={geometry.path} />
                    <path
                      className="graph-edge__line"
                      d={geometry.path}
                      stroke={color}
                      markerEnd={
                        edge.kind === 'related' ? undefined : `url(#${uid}-arrow-${edge.kind})`
                      }
                    />
                  </g>
                );
              })}
            </g>

            <g className="graph-nodes">
              {displayData.displayNodes.map((node) => {
                const isActive = activeNodeId === node.id;
                const classes = ['graph-node'];
                if (node.isCenter) classes.push('graph-node--center', 'graph-node--selected');
                if (isActive) classes.push('graph-node--active');
                const strokeColor = node.isCenter
                  ? 'var(--accent-strong)'
                  : RELATION_COLORS[node.zone === 'center' ? 'related' : node.zone];
                return (
                  <g
                    key={node.id}
                    className={classes.join(' ')}
                    transform={`translate(${node.x} ${node.y})`}
                    data-node-id={node.id}
                    data-x={node.x}
                    data-y={node.y}
                    data-zone={node.zone}
                    data-graph-interactive="true"
                    role="button"
                    tabIndex={0}
                    aria-label={
                      node.isCenter ? `当前中心概念 ${node.name}` : `打开概念 ${node.name}`
                    }
                    aria-current={node.isCenter ? 'true' : undefined}
                    onClick={() => {
                      if (!node.isCenter) switchCenter(node.id);
                    }}
                    onKeyDown={(event) => handleNodeKeyDown(event, node)}
                    onPointerEnter={() => setActiveNodeId(node.id)}
                    onPointerLeave={() =>
                      setActiveNodeId((prev) => (prev === node.id ? null : prev))
                    }
                    onFocus={() => setActiveNodeId(node.id)}
                    onBlur={() => setActiveNodeId((prev) => (prev === node.id ? null : prev))}
                  >
                    <circle className="graph-node__ring" r={node.radius + 6} />
                    <circle
                      className="graph-node__circle"
                      r={node.radius}
                      fill={node.isCenter ? 'var(--accent-strong)' : 'var(--surface)'}
                      stroke={strokeColor}
                    />
                    {node.isCenter ? (
                      <text className="graph-node__center-text" textAnchor="middle" dy="0.35em">
                        中心
                      </text>
                    ) : null}
                    <text
                      className={`graph-node__label${node.isCenter ? ' graph-node__label--center' : ''}`}
                      y={node.radius + 18}
                      textAnchor="middle"
                    >
                      {node.name}
                    </text>
                  </g>
                );
              })}
            </g>
          </g>
        </svg>
      </div>

      {displayData.overflow > 0 ? (
        <p className="graph-note">
          另有 {displayData.overflow} 个邻居未在图中展开，可在下方关系列表继续查看。
        </p>
      ) : null}

      {selectedEdge ? (
        <EdgeEvidence
          edge={selectedEdge}
          conceptNames={neighborhood.conceptNames}
          evidences={selectedEvidences}
          onOpenEvidence={onOpenEvidence}
          onClose={() => setSelectedEdgeId(null)}
        />
      ) : null}
    </div>
  );
}
