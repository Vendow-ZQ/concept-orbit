// 全局知识图谱（Obsidian 风格）：全屏力导向动态图，节点可拖动，左右栏可收起。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import type { Concept, Id, Relation, RelationKind, Store } from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { readLastConceptId } from '../shell/lastConcept';
import { ConceptTree } from './ConceptTree';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';
import { useForceGraph, type ForceSettings } from './useForceGraph';
import { useSidePanels } from './useSidePanels';
import { WorkspaceHeader } from './WorkspaceHeader';

export interface KnowledgeGraphViewProps {
  store?: Store;
  ready?: boolean;
}

interface GraphSettings extends ForceSettings {
  textOpacity: number;
  nodeSize: number;
  linkWidth: number;
  arrows: boolean;
}

const DEFAULT_SETTINGS: GraphSettings = {
  centerForce: 0.6,
  repulsion: 900,
  linkDistance: 110,
  linkForce: 0.045,
  textOpacity: 0.85,
  nodeSize: 1,
  linkWidth: 1,
  arrows: false,
};

const RELATION_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

const LEFT_KEY = 'concept-orbit:graph-left';
const RIGHT_KEY = 'concept-orbit:graph-right';

function readOpen(key: string, fallback: boolean): boolean {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

function writeOpen(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // 忽略隐私模式写入失败
  }
}

function KnowledgeGraphInner() {
  const { store, ready } = useWikiStore();
  const { openConcept } = useNavigation();
  const query = useStoreQuery<{ concepts: Concept[]; relations: Relation[] }>(
    async () => {
      const [concepts, relations] = await Promise.all([store.getConcepts(), store.getRelations()]);
      return { concepts, relations };
    },
    [store],
    { concepts: [] as Concept[], relations: [] as Relation[] }
  );

  const { concepts, relations } = query.data;
  const [leftOpen, setLeftOpen] = useState(() => readOpen(LEFT_KEY, true));
  const [rightOpen, setRightOpen] = useState(() => readOpen(RIGHT_KEY, true));
  const panels = useSidePanels('graph');
  const [search, setSearch] = useState('');
  const [kinds, setKinds] = useState<Record<RelationKind, boolean>>({
    prereq: true,
    applies: true,
    related: true,
  });
  const [settings, setSettings] = useState<GraphSettings>(DEFAULT_SETTINGS);
  const [hoveredId, setHoveredId] = useState<Id | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [lag, setLag] = useState({ x: 0, y: 0 });
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const centeredRef = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const zoomRafRef = useRef<number | null>(null);
  const zoomTargetRef = useRef<{ x: number; y: number; k: number } | null>(null);
  const nodeDragRef = useRef<{
    id: Id;
    pointerId: number;
    startX: number;
    startY: number;
    nodeX: number;
    nodeY: number;
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const panVelRef = useRef({ x: 0, y: 0 });
  const lagPosRef = useRef({ x: 0, y: 0 });
  const lagVelRef = useRef({ x: 0, y: 0 });
  const panAnimRafRef = useRef<number | null>(null);

  const visibleRelations = useMemo(
    () => relations.filter((relation) => kinds[relation.kind]),
    [relations, kinds]
  );

  const nodeIds = useMemo(() => concepts.map((concept) => concept.id), [concepts]);
  const links = useMemo(
    () =>
      visibleRelations.map((relation) => ({
        from: relation.from,
        to: relation.to,
        kind: relation.kind,
      })),
    [visibleRelations]
  );
  const sim = useForceGraph(nodeIds, links, settings);

  const degreeById = useMemo(() => {
    const map = new Map<Id, number>();
    for (const relation of relations) {
      map.set(relation.from, (map.get(relation.from) ?? 0) + 1);
      map.set(relation.to, (map.get(relation.to) ?? 0) + 1);
    }
    return map;
  }, [relations]);

  const nodeById = useMemo(() => new Map(sim.nodes.map((node) => [node.id, node])), [sim.nodes]);

  const normalizedSearch = search.trim().toLowerCase();
  const matchedIds = useMemo(() => {
    if (!normalizedSearch) return new Set<Id>();
    return new Set(
      concepts
        .filter((concept) =>
          [concept.name, ...concept.aliases].join(' ').toLowerCase().includes(normalizedSearch)
        )
        .map((concept) => concept.id)
    );
  }, [concepts, normalizedSearch]);

  const neighborIds = useMemo(() => {
    const set = new Set<Id>();
    if (!hoveredId) return set;
    for (const relation of visibleRelations) {
      if (relation.from === hoveredId) set.add(relation.to);
      if (relation.to === hoveredId) set.add(relation.from);
    }
    return set;
  }, [hoveredId, visibleRelations]);

  // 监听画布尺寸，首次得到尺寸时把原点居中（画布挂载后重新监听）
  const showGraph = ready && !(query.loading && concepts.length === 0);
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const update = (): void => {
      const rect = element.getBoundingClientRect();
      setStageSize((previous) =>
        previous.w === rect.width && previous.h === rect.height
          ? previous
          : { w: rect.width, h: rect.height }
      );
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [showGraph]);

  useEffect(() => {
    if (centeredRef.current || stageSize.w === 0) return;
    centeredRef.current = true;
    const centered = { x: stageSize.w / 2, y: stageSize.h / 2, k: 1 };
    viewRef.current = centered;
    setView(centered);
  }, [stageSize]);

  // 缓动到目标视图（滚轮缩放与重置视图的平滑过渡）
  const animateView = useCallback((target: { x: number; y: number; k: number }): void => {
    zoomTargetRef.current = target;
    if (zoomRafRef.current !== null) return;
    const tick = (): void => {
      const goal = zoomTargetRef.current;
      if (!goal) {
        zoomRafRef.current = null;
        return;
      }
      const current = viewRef.current;
      const next = {
        x: current.x + (goal.x - current.x) * 0.26,
        y: current.y + (goal.y - current.y) * 0.26,
        k: current.k + (goal.k - current.k) * 0.26,
      };
      const done =
        Math.abs(goal.x - next.x) < 0.4 &&
        Math.abs(goal.y - next.y) < 0.4 &&
        Math.abs(goal.k - next.k) < 0.002;
      const applied = done ? goal : next;
      viewRef.current = applied;
      setView(applied);
      if (done) {
        zoomRafRef.current = null;
        zoomTargetRef.current = null;
        return;
      }
      zoomRafRef.current = requestAnimationFrame(tick);
    };
    zoomRafRef.current = requestAnimationFrame(tick);
  }, []);

  const stopViewAnimation = useCallback((): void => {
    if (zoomRafRef.current !== null) {
      cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = null;
    }
    zoomTargetRef.current = null;
  }, []);

  useEffect(() => stopViewAnimation, [stopViewAnimation]);

  // 拖动画布时的惯性与节点延迟跟随：松手后画布缓缓停下，节点带一点滞后回弹
  const tickPanGraph = (): void => {
    if (panRef.current === null) {
      const velocity = panVelRef.current;
      if (Math.abs(velocity.x) > 0.08 || Math.abs(velocity.y) > 0.08) {
        const current = viewRef.current;
        const next = { x: current.x + velocity.x, y: current.y + velocity.y, k: current.k };
        viewRef.current = next;
        setView(next);
        lagVelRef.current.x -= velocity.x * 0.22;
        lagVelRef.current.y -= velocity.y * 0.22;
        velocity.x *= 0.86;
        velocity.y *= 0.86;
      } else {
        velocity.x = 0;
        velocity.y = 0;
      }
    }
    const lp = lagPosRef.current;
    const lv = lagVelRef.current;
    lv.x += (0 - lp.x) * 0.16;
    lv.y += (0 - lp.y) * 0.16;
    lv.x *= 0.78;
    lv.y *= 0.78;
    lp.x = Math.max(-20, Math.min(20, lp.x + lv.x));
    lp.y = Math.max(-20, Math.min(20, lp.y + lv.y));
    const settled =
      Math.abs(lp.x) < 0.05 &&
      Math.abs(lp.y) < 0.05 &&
      Math.abs(lv.x) < 0.05 &&
      Math.abs(lv.y) < 0.05;
    if (settled) {
      lp.x = 0;
      lp.y = 0;
      lv.x = 0;
      lv.y = 0;
    }
    setLag({ x: lp.x, y: lp.y });
    const inertia =
      panRef.current === null &&
      (Math.abs(panVelRef.current.x) > 0.08 || Math.abs(panVelRef.current.y) > 0.08);
    if (!settled || inertia || panRef.current !== null) {
      panAnimRafRef.current = requestAnimationFrame(tickPanGraph);
    } else {
      panAnimRafRef.current = null;
    }
  };

  const ensurePanAnim = (): void => {
    if (panAnimRafRef.current === null) {
      panAnimRafRef.current = requestAnimationFrame(tickPanGraph);
    }
  };

  useEffect(() => {
    return () => {
      if (panAnimRafRef.current !== null) cancelAnimationFrame(panAnimRafRef.current);
    };
  }, []);

  const updateSetting = <K extends keyof GraphSettings>(key: K, value: GraphSettings[K]): void => {
    setSettings((previous) => ({ ...previous, [key]: value }));
  };

  const toggleLeft = (value: boolean): void => {
    setLeftOpen(value);
    writeOpen(LEFT_KEY, value);
  };

  const toggleRight = (value: boolean): void => {
    setRightOpen(value);
    writeOpen(RIGHT_KEY, value);
  };

  const resetView = (): void => {
    panVelRef.current = { x: 0, y: 0 };
    const rect = stageRef.current?.getBoundingClientRect();
    animateView({
      x: (rect?.width ?? stageSize.w) / 2,
      y: (rect?.height ?? stageSize.h) / 2,
      k: 1,
    });
    sim.reheat(0.8);
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>): void => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    const nodeElement = target.closest<SVGGElement>('.fg-node');
    const id = nodeElement?.dataset.id;
    if (id) {
      const node = nodeById.get(id);
      if (!node) return;
      nodeDragRef.current = {
        id,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        nodeX: node.x,
        nodeY: node.y,
        moved: false,
      };
      panVelRef.current = { x: 0, y: 0 };
      sim.startDrag(id);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    stopViewAnimation();
    panVelRef.current = { x: 0, y: 0 };
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      originX: viewRef.current.x,
      originY: viewRef.current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    ensurePanAnim();
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = nodeDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      sim.dragTo(drag.id, drag.nodeX + dx / viewRef.current.k, drag.nodeY + dy / viewRef.current.k);
      return;
    }
    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      const stepX = event.clientX - pan.lastX;
      const stepY = event.clientY - pan.lastY;
      pan.lastX = event.clientX;
      pan.lastY = event.clientY;
      const next = {
        x: pan.originX + (event.clientX - pan.startX),
        y: pan.originY + (event.clientY - pan.startY),
        k: viewRef.current.k,
      };
      viewRef.current = next;
      setView(next);
      if (stepX !== 0 || stepY !== 0) {
        panVelRef.current = { x: stepX * 0.65, y: stepY * 0.65 };
        lagVelRef.current.x -= stepX * 0.22;
        lagVelRef.current.y -= stepY * 0.22;
        ensurePanAnim();
      }
    }
  };

  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = nodeDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      nodeDragRef.current = null;
      sim.endDrag(drag.id);
      if (!drag.moved) openConcept(drag.id);
      return;
    }
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null;
      ensurePanAnim();
    }
  };

  const onPointerCancel = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = nodeDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      nodeDragRef.current = null;
      sim.endDrag(drag.id);
    }
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null;
      panVelRef.current = { x: 0, y: 0 };
      ensurePanAnim();
    }
  };

  const onWheel = (event: ReactWheelEvent<SVGSVGElement>): void => {
    panVelRef.current = { x: 0, y: 0 };
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    const current = zoomTargetRef.current ?? viewRef.current;
    const k = Math.min(3.5, Math.max(0.25, current.k * factor));
    const scale = k / current.k;
    animateView({
      k,
      x: mx - (mx - current.x) * scale,
      y: my - (my - current.y) * scale,
    });
  };

  if (!showGraph) {
    return (
      <div className="fg-page fg-page--state">
        <p className="fg-state-text">加载中…</p>
      </div>
    );
  }

  return (
    <div className="fg-page">
      <aside
        className={`side-panel side-panel--left${leftOpen ? '' : ' side-panel--closed'}${
          panels.left.dragging ? ' side-panel--resizing' : ''
        }`}
        style={leftOpen ? { width: panels.left.width, flexBasis: panels.left.width } : undefined}
      >
        <ConceptTree
          concepts={concepts}
          onOpenConcept={(conceptId) => openConcept(conceptId)}
          onCollapse={() => toggleLeft(false)}
        />
        <div
          className="side-panel__resize"
          aria-label="调整概念栏宽度"
          {...panels.left.resizerProps}
        />
      </aside>
      {!leftOpen ? (
        <button
          type="button"
          className="side-tab side-tab--left"
          aria-label="展开概念栏"
          onClick={() => toggleLeft(true)}
        >
          ›
        </button>
      ) : null}

      <main className="fg-main">
        <WorkspaceHeader
          title="Concept Orbit"
          leftClosed={!leftOpen}
          rightClosed={!rightOpen}
          left={
            <>
              <button
                type="button"
                className="ws-head__btn"
                onClick={() => openConcept(readLastConceptId())}
              >
                概念
              </button>
              <button
                type="button"
                className="ws-head__btn"
                onClick={() => {
                  window.location.hash = '#/ask';
                }}
              >
                问答
              </button>
            </>
          }
          right={
            <button
              type="button"
              className={`ws-head__btn${rightOpen ? ' is-active' : ''}`}
              onClick={() => toggleRight(!rightOpen)}
            >
              图谱设置
            </button>
          }
        />
        <div className="fg-stage" ref={stageRef}>
        <svg
          ref={svgRef}
          className="fg-svg"
          role="img"
          aria-label="概念知识图谱"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onWheel={onWheel}
        >
          {settings.arrows ? (
            <defs>
              <marker
                id="fg-arrow"
                viewBox="0 0 10 10"
                refX="18"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#a9b4c4" />
              </marker>
            </defs>
          ) : null}
          <g transform={`translate(${view.x + lag.x} ${view.y + lag.y}) scale(${view.k})`}>
            {visibleRelations.map((relation) => {
              const from = nodeById.get(relation.from);
              const to = nodeById.get(relation.to);
              if (!from || !to) return null;
              const active = hoveredId !== null && (relation.from === hoveredId || relation.to === hoveredId);
              const dimmed = hoveredId !== null && !active;
              return (
                <line
                  key={relation.id}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={active ? 'var(--accent)' : '#a9b4c4'}
                  strokeWidth={(active ? 1.8 : 1) * settings.linkWidth}
                  strokeOpacity={dimmed ? 0.1 : active ? 0.85 : 0.55}
                  strokeDasharray={relation.kind === 'related' ? '5 5' : undefined}
                  markerEnd={settings.arrows && relation.kind !== 'related' ? 'url(#fg-arrow)' : undefined}
                />
              );
            })}

            {concepts.map((concept) => {
              const node = nodeById.get(concept.id);
              if (!node) return null;
              const active = hoveredId === concept.id;
              const neighbor = neighborIds.has(concept.id);
              const searchMiss = normalizedSearch.length > 0 && !matchedIds.has(concept.id);
              const dimmed =
                searchMiss || (hoveredId !== null && !active && !neighbor);
              const degree = degreeById.get(concept.id) ?? 0;
              const radius = (4 + Math.sqrt(degree) * 1.5) * settings.nodeSize;
              const labelOpacity = dimmed
                ? 0.12
                : active || neighbor
                  ? 1
                  : settings.textOpacity;
              return (
                <g
                  key={concept.id}
                  className={`fg-node${active ? ' fg-node--active' : ''}`}
                  data-id={concept.id}
                  transform={`translate(${node.x} ${node.y})`}
                  style={{ opacity: dimmed ? 0.28 : 1 }}
                  onMouseEnter={() => setHoveredId(concept.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <circle className="fg-node__halo" r={radius + 7} />
                  <circle
                    className="fg-node__dot"
                    r={active ? radius * 1.35 : radius}
                    fill={active ? 'var(--accent)' : neighbor ? '#5b6470' : '#98a3b1'}
                  />
                  <text className="fg-node__label" y={radius + 15} textAnchor="middle" style={{ opacity: labelOpacity }}>
                    {concept.name}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        </div>
      </main>

      <aside
        className={`side-panel side-panel--right${rightOpen ? '' : ' side-panel--closed'}${
          panels.right.dragging ? ' side-panel--resizing' : ''
        }`}
        style={rightOpen ? { width: panels.right.width, flexBasis: panels.right.width } : undefined}
      >
        <div className="concept-tree">
          <div className="side-panel__head">
            <span className="side-panel__title">图谱</span>
            <button
              type="button"
              className="side-panel__icon"
              onClick={() => toggleRight(false)}
              aria-label="收起图谱设置"
            >
              ›
            </button>
          </div>
          <div className="fg-controls">
            <section className="fg-section">
              <h3>筛选</h3>
              <input
                className="side-search"
                type="search"
                placeholder="筛选节点…"
                aria-label="筛选节点"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div className="fg-kinds">
                {(['prereq', 'applies', 'related'] as const).map((kind) => (
                  <label key={kind} className="fg-check">
                    <input
                      type="checkbox"
                      checked={kinds[kind]}
                      onChange={() =>
                        setKinds((previous) => ({ ...previous, [kind]: !previous[kind] }))
                      }
                    />
                    {RELATION_LABEL[kind]}
                  </label>
                ))}
              </div>
            </section>

            <section className="fg-section">
              <h3>显示</h3>
              <label className="fg-slider">
                <span>
                  文字透明度 <b>{settings.textOpacity.toFixed(2)}</b>
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.textOpacity}
                  onChange={(event) => updateSetting('textOpacity', Number(event.target.value))}
                />
              </label>
              <label className="fg-slider">
                <span>
                  节点大小 <b>{settings.nodeSize.toFixed(2)}</b>
                </span>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.05"
                  value={settings.nodeSize}
                  onChange={(event) => updateSetting('nodeSize', Number(event.target.value))}
                />
              </label>
              <label className="fg-slider">
                <span>
                  连线粗细 <b>{settings.linkWidth.toFixed(2)}</b>
                </span>
                <input
                  type="range"
                  min="0.5"
                  max="2.5"
                  step="0.1"
                  value={settings.linkWidth}
                  onChange={(event) => updateSetting('linkWidth', Number(event.target.value))}
                />
              </label>
              <label className="fg-check">
                <input
                  type="checkbox"
                  checked={settings.arrows}
                  onChange={(event) => updateSetting('arrows', event.target.checked)}
                />
                箭头
              </label>
            </section>

            <section className="fg-section">
              <h3>力度</h3>
              <label className="fg-slider">
                <span>
                  图谱向心力 <b>{settings.centerForce.toFixed(2)}</b>
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.centerForce}
                  onChange={(event) => updateSetting('centerForce', Number(event.target.value))}
                />
              </label>
              <label className="fg-slider">
                <span>
                  节点间斥力 <b>{Math.round(settings.repulsion)}</b>
                </span>
                <input
                  type="range"
                  min="300"
                  max="2000"
                  step="50"
                  value={settings.repulsion}
                  onChange={(event) => updateSetting('repulsion', Number(event.target.value))}
                />
              </label>
              <label className="fg-slider">
                <span>
                  连线距离 <b>{Math.round(settings.linkDistance)}</b>
                </span>
                <input
                  type="range"
                  min="60"
                  max="220"
                  step="5"
                  value={settings.linkDistance}
                  onChange={(event) => updateSetting('linkDistance', Number(event.target.value))}
                />
              </label>
              <label className="fg-slider">
                <span>
                  连线拉力 <b>{settings.linkForce.toFixed(3)}</b>
                </span>
                <input
                  type="range"
                  min="0.01"
                  max="0.15"
                  step="0.005"
                  value={settings.linkForce}
                  onChange={(event) => updateSetting('linkForce', Number(event.target.value))}
                />
              </label>
            </section>

            <button type="button" className="fg-reset" onClick={resetView}>
              重置视图
            </button>
          </div>
        </div>
        <div
          className="side-panel__resize"
          aria-label="调整图谱设置宽度"
          {...panels.right.resizerProps}
        />
      </aside>
      {!rightOpen ? (
        <button
          type="button"
          className="side-tab side-tab--right"
          aria-label="展开图谱设置"
          onClick={() => toggleRight(true)}
        >
          ‹
        </button>
      ) : null}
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
