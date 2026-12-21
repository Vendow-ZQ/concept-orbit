// 概念页：点阵笔记本上的知识卡片图板（文本 / 动态 UI / 视频 / 代码 / 图片）
// 卡片可拖动、缩放、旋转，双击文本卡片即可编辑；左右栏均可收起。
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  WheelEvent as ReactWheelEvent,
} from 'react';
import {
  usePanel,
  type ChangeSet,
  type Concept,
  type ConceptResource,
  type Evidence,
  type Id,
  type Relation,
  type RelationKind,
  type ResearchPage,
  type Source,
  type Store,
  type WikiBlock,
} from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { findMentions } from './aliasMatch';
import { ChangePreview } from './ChangePreview';
import { ConceptTree } from './ConceptTree';
import { InlineText } from './rich/InlineText';
import { FunctionLab } from './rich/FunctionLab';
import { NotebookCell } from './rich/NotebookCell';
import { WikiBlocks } from './rich/WikiBlocks';
import { YouTubeEmbed } from './rich/YouTubeEmbed';
import { WikiStoreBoundary, WikiStoreProvider, useWikiStore } from './storeBridge';
import { useSidePanels } from './useSidePanels';
import { useStoreQuery } from './useStoreQuery';

export interface WikiViewProps {
  store?: Store;
  ready?: boolean;
  conceptId: Id;
}

interface WikiData {
  concept?: Concept;
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  sources: Source[];
  changeSets: ChangeSet[];
  pages: ResearchPage[];
}

type CardType = 'text' | 'dynamic' | 'youtube' | 'code' | 'image';
type LayoutMode = 'single' | 'double' | 'triple';

interface BoardCardModel {
  id: string;
  type: CardType;
  heading?: string;
  body?: string;
  blocks?: WikiBlock[];
  blocksBefore?: WikiBlock[];
  blocksAfter?: WikiBlock[];
  block?: WikiBlock;
  extraBlocks?: WikiBlock[];
  source:
    | { kind: 'summary' }
    | { kind: 'section'; index: number }
    | { kind: 'block'; sectionIndex: number };
}

interface CardLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
}

interface BoardLayout {
  mode: LayoutMode;
  cards: Record<string, CardLayout>;
}

const CELL = 24;
const GAP = 1;
const PAD = 16;

const LEFT_KEY = 'concept-orbit:concept-left';
const RIGHT_KEY = 'concept-orbit:concept-right';

const INTERACTIVE_BLOCKS = new Set<WikiBlock['kind']>([
  'functionLab',
  'youtube',
  'notebook',
  'image',
]);

const RELATION_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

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

function storageKey(conceptId: Id): string {
  return `concept-orbit:board:v2:${conceptId}`;
}

function readStoredLayout(conceptId: Id): BoardLayout | null {
  try {
    const raw = window.localStorage.getItem(storageKey(conceptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BoardLayout;
    if (!parsed || typeof parsed !== 'object' || !parsed.cards || typeof parsed.cards !== 'object') {
      return null;
    }
    if (parsed.mode !== 'single' && parsed.mode !== 'double' && parsed.mode !== 'triple') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistLayout(conceptId: Id, layout: BoardLayout): void {
  try {
    window.localStorage.setItem(storageKey(conceptId), JSON.stringify(layout));
  } catch {
    // 忽略隐私模式写入失败
  }
}

function buildCards(concept: Concept): BoardCardModel[] {
  const cards: BoardCardModel[] = [];
  cards.push({
    id: 'summary',
    type: 'text',
    body: concept.wiki.summary,
    source: { kind: 'summary' },
  });
  concept.wiki.sections.forEach((section, sectionIndex) => {
    const blocks = section.blocks ?? [];
    const interactive = blocks.filter((block) => INTERACTIVE_BLOCKS.has(block.kind));
    const nonImageInteractive = interactive.filter((block) => block.kind !== 'image');
    const inlineBlocks = blocks.filter((block) => !INTERACTIVE_BLOCKS.has(block.kind));
    const source = { kind: 'block' as const, sectionIndex };

    // 动态 UI / 可运行代码小节：把标题、正文、文字块与交互块合并为同一张卡
    const mergeableKinds = nonImageInteractive.every(
      (block) =>
        block.kind === nonImageInteractive[0].kind &&
        (block.kind === 'functionLab' || block.kind === 'notebook')
    );
    if (nonImageInteractive.length >= 1 && mergeableKinds) {
      const first = nonImageInteractive[0];
      const firstIndex = blocks.indexOf(first);
      const beforeBlocks = blocks
        .slice(0, firstIndex)
        .filter((block) => !INTERACTIVE_BLOCKS.has(block.kind));
      const afterBlocks = inlineBlocks.filter((block) => !beforeBlocks.includes(block));
      const type: CardType = first.kind === 'functionLab' ? 'dynamic' : 'code';
      cards.push({
        id: `sec-${sectionIndex}-blk-${firstIndex}`,
        type,
        heading: section.heading,
        body: section.body,
        blocksBefore: beforeBlocks,
        blocksAfter: afterBlocks,
        block: first,
        extraBlocks: nonImageInteractive.slice(1),
        source,
      });
      blocks.forEach((block, blockIndex) => {
        if (block.kind === 'image') {
          cards.push({ id: `sec-${sectionIndex}-blk-${blockIndex}`, type: 'image', block, source });
        }
      });
      return;
    }

    if (section.heading || section.body.trim() || inlineBlocks.length > 0) {
      cards.push({
        id: `sec-${sectionIndex}-text`,
        type: 'text',
        heading: section.heading,
        body: section.body,
        blocks: inlineBlocks,
        source: { kind: 'section', index: sectionIndex },
      });
    }
    blocks.forEach((block, blockIndex) => {
      const id = `sec-${sectionIndex}-blk-${blockIndex}`;
      if (block.kind === 'functionLab') cards.push({ id, type: 'dynamic', block, source });
      else if (block.kind === 'youtube') cards.push({ id, type: 'youtube', block, source });
      else if (block.kind === 'notebook') cards.push({ id, type: 'code', block, source });
      else if (block.kind === 'image') cards.push({ id, type: 'image', block, source });
    });
  });
  return cards;
}

function estimateHeight(card: BoardCardModel, widthUnits: number): number {
  if (card.type === 'image') return 12;
  const widthPx = widthUnits * CELL;
  const charsPerLine = Math.max(20, Math.floor((widthPx - 48) / 14));
  let lines = 0;
  if (card.heading) lines += 2;
  if (card.body) lines += Math.ceil(card.body.length / charsPerLine) + 1;
  const textBlocks = [...(card.blocks ?? []), ...(card.blocksBefore ?? []), ...(card.blocksAfter ?? [])];
  for (const block of textBlocks) {
    if (block.kind === 'formula') lines += 4;
    else if (block.kind === 'table') lines += 4 + block.rows.length * 2;
    else if (block.kind === 'list') lines += block.items.length + 2;
    else if (block.kind === 'callout') lines += 4;
    else if (block.kind === 'quote') lines += 3;
    else if (block.kind === 'conceptLinks') lines += 3;
    else lines += 3;
  }
  if (card.type === 'text') return Math.max(5, Math.min(60, lines + 3));
  const extraCount = card.extraBlocks?.length ?? 0;
  if (card.type === 'youtube') {
    const videoCells = Math.ceil(((widthPx - 24) * 9) / 16 / CELL) + 2;
    return Math.min(90, videoCells * (1 + extraCount) + lines + 1);
  }
  if (card.type === 'code') {
    const codeCharsPerLine = Math.max(24, Math.floor((widthPx - 64) / 8));
    const cells = [card.block, ...(card.extraBlocks ?? [])].filter(
      (item): item is Extract<WikiBlock, { kind: 'notebook' }> =>
        Boolean(item && item.kind === 'notebook')
    );
    let total = 0;
    for (const cell of cells) {
      let wrapped = 0;
      for (const line of cell.code.split('\n')) {
        wrapped += Math.max(1, Math.ceil(line.length / codeCharsPerLine));
      }
      const codePx = wrapped * 22 + 32;
      total += Math.ceil((codePx + 170) / CELL) + 1;
    }
    return Math.min(90, total + lines + 1);
  }
  return Math.min(80, 21 * (1 + extraCount) + lines + 1);
}

function columnWidth(cols: number, mode: LayoutMode): { count: number; width: number } {
  const count = mode === 'single' ? 1 : mode === 'double' ? 2 : 3;
  if (count === 1) return { count, width: cols };
  return { count, width: Math.max(8, Math.floor((cols - (count - 1) * GAP) / count)) };
}

function rectsOverlap(a: CardLayout, b: CardLayout): boolean {
  return (
    a.x < b.x + b.w + GAP &&
    a.x + a.w + GAP > b.x &&
    a.y < b.y + b.h + GAP &&
    a.y + a.h + GAP > b.y
  );
}

/**
 * 自动弹开算法：
 * - 卡片之间保留 GAP（1 格 = 24px）缓冲，进入缓冲范围即视为碰撞；
 * - 被拖动/缩放的卡片保持不动，相邻卡片沿最小穿透方向（水平或垂直）被推开；
 * - 推开后继续检查它与其他卡片的碰撞，形成链式弹开，最多 4 层、单卡最多被推 4 次；
 * - 卡片位置限制在画布列宽内，水平推不动时自动改推垂直方向。
 */
function resolveCollisions(
  input: Record<string, CardLayout>,
  movedId: string,
  cols: number
): Record<string, CardLayout> {
  const cards: Record<string, CardLayout> = { ...input };
  const queue: string[] = [movedId];
  const pushCount = new Map<string, number>();
  let guard = 0;
  while (queue.length > 0 && guard < 160) {
    guard += 1;
    const id = queue.shift() as string;
    const current = cards[id];
    if (!current) continue;
    if ((pushCount.get(id) ?? 0) >= 4) continue;
    for (const otherId of Object.keys(cards)) {
      if (otherId === id) continue;
      const other = cards[otherId];
      if (!rectsOverlap(current, other)) continue;
      const overlapX = Math.min(
        current.x + current.w + GAP - other.x,
        other.x + other.w + GAP - current.x
      );
      const overlapY = Math.min(
        current.y + current.h + GAP - other.y,
        other.y + other.h + GAP - current.y
      );
      const pushRight = current.x + current.w / 2 <= other.x + other.w / 2;
      const pushDown = current.y + current.h / 2 <= other.y + other.h / 2;
      const candidateX: CardLayout = {
        ...other,
        x: Math.min(
          Math.max(0, cols - other.w),
          Math.max(0, pushRight ? current.x + current.w + GAP : current.x - GAP - other.w)
        ),
      };
      const candidateY: CardLayout = {
        ...other,
        y: Math.max(0, pushDown ? current.y + current.h + GAP : current.y - GAP - other.h),
      };
      const xValid = !rectsOverlap(current, candidateX);
      const yValid = !rectsOverlap(current, candidateY);
      let next: CardLayout;
      if (overlapX <= overlapY) {
        if (xValid) next = candidateX;
        else if (yValid) next = candidateY;
        else next = overlapX < overlapY ? candidateX : candidateY;
      } else if (yValid) {
        next = candidateY;
      } else if (xValid) {
        next = candidateX;
      } else {
        next = candidateY;
      }
      if (next.x !== other.x || next.y !== other.y) {
        cards[otherId] = next;
        pushCount.set(otherId, (pushCount.get(otherId) ?? 0) + 1);
        queue.push(otherId);
      }
    }
  }
  return cards;
}

function normalizeLayout(layout: BoardLayout, cols: number): BoardLayout {
  let cards = { ...layout.cards };
  for (const id of Object.keys(cards)) {
    cards = resolveCollisions(cards, id, cols);
  }
  return { ...layout, cards };
}

function buildLayout(cards: BoardCardModel[], cols: number, mode: LayoutMode): BoardLayout {
  const { count, width } = columnWidth(cols, mode);
  const heights = new Array<number>(count).fill(0);
  const layoutCards: Record<string, CardLayout> = {};
  for (const card of cards) {
    let target = 0;
    for (let index = 1; index < count; index++) {
      if (heights[index] < heights[target]) target = index;
    }
    const height = estimateHeight(card, width);
    layoutCards[card.id] = {
      x: target * (width + GAP),
      y: heights[target],
      w: width,
      h: height,
      rot: 0,
    };
    heights[target] = heights[target] + height + GAP;
  }
  return { mode, cards: layoutCards };
}

function WikiEvidencePanel({
  evidenceId,
  store,
  onClose,
}: {
  evidenceId: Id;
  store: Store;
  onClose: () => void;
}) {
  const query = useStoreQuery(
    async () => {
      const evidence = await store.getEvidenceById(evidenceId);
      const sources = await store.getSources();
      const source = evidence ? sources.find((item) => item.id === evidence.sourceId) : undefined;
      const segment = source?.segments.find((item) => item.id === evidence?.segmentId);
      return { evidence, source, segment };
    },
    [store, evidenceId],
    {
      evidence: undefined as Evidence | undefined,
      source: undefined as Source | undefined,
      segment: undefined as Source['segments'][number] | undefined,
    }
  );

  if (query.loading) return <p className="wiki-muted">正在读取旁证…</p>;
  if (!query.data.evidence || !query.data.source || !query.data.segment) {
    return (
      <div className="wiki-evidence-panel">
        <p className="wiki-error">来源缺失，请补充来源或重新导入原文。</p>
        <button type="button" className="wiki-btn" onClick={onClose}>
          关闭
        </button>
      </div>
    );
  }

  const { evidence, source, segment } = query.data;
  const at = segment.text.indexOf(evidence.quote);
  const before = at >= 0 ? segment.text.slice(0, at) : segment.text;
  const quote = at >= 0 ? evidence.quote : '';
  const after = at >= 0 ? segment.text.slice(at + evidence.quote.length) : '';

  return (
    <div className="wiki-evidence-panel">
      <p className="wiki-small">
        <strong>{source.title}</strong>
      </p>
      <p className="wiki-muted wiki-small">
        {source.course}
        {source.version ? ` · ${source.version}` : ''} · {segment.label}
      </p>
      {source.url ? (
        <p className="wiki-small">
          <a href={source.url} target="_blank" rel="noreferrer">
            打开原始出处
          </a>
        </p>
      ) : null}
      <blockquote className="wiki-evidence-quote">
        {quote ? (
          <>
            {before}
            <mark>{quote}</mark>
            {after}
          </>
        ) : (
          <>
            <mark>{evidence.quote}</mark>
            <span className="wiki-error"> （引文未能定位到原文片段）</span>
          </>
        )}
      </blockquote>
      <button type="button" className="wiki-btn" onClick={onClose}>
        返回
      </button>
    </div>
  );
}

function WikiPanelHost() {
  const { store, ready } = useWikiStore();
  const { changePreviewRequest, evidenceRequest } = useNavigation();
  const { openPanel, closePanel } = usePanel();
  const previewId = changePreviewRequest?.changeSetId;
  const evidenceId = evidenceRequest?.from === 'wiki' ? evidenceRequest.evidenceId : undefined;

  useEffect(() => {
    if (!ready || !previewId) return;
    openPanel({
      title: '更新预览',
      content: <ChangePreview changeSetId={previewId} store={store} onClose={closePanel} />,
    });
  }, [ready, previewId, store, openPanel, closePanel]);

  useEffect(() => {
    if (!ready || !evidenceId) return;
    openPanel({
      title: '旁证',
      content: (
        <WikiStoreProvider store={store} ready={ready}>
          <WikiEvidencePanel evidenceId={evidenceId} store={store} onClose={closePanel} />
        </WikiStoreProvider>
      ),
    });
  }, [ready, evidenceId, store, openPanel, closePanel]);

  return null;
}

function ResourceRow({
  resource,
  onOpenEvidence,
}: {
  resource: ConceptResource;
  onOpenEvidence: (evidenceId: Id) => void;
}) {
  const body = (
    <>
      <span className="rail-row__title">{resource.title}</span>
      {resource.meta ? <span className="rail-row__meta">{resource.meta}</span> : null}
    </>
  );
  if (resource.evidenceId) {
    return (
      <li>
        <button
          type="button"
          className="rail-row"
          onClick={() => onOpenEvidence(resource.evidenceId as Id)}
        >
          {body}
        </button>
      </li>
    );
  }
  if (resource.href?.startsWith('#')) {
    return (
      <li>
        <a className="rail-row" href={resource.href}>
          {body}
        </a>
      </li>
    );
  }
  if (resource.href) {
    return (
      <li>
        <a className="rail-row" href={resource.href} target="_blank" rel="noreferrer">
          {body}
        </a>
      </li>
    );
  }
  return (
    <li>
      <span className="rail-row">{body}</span>
    </li>
  );
}

function WikiBoardInner({ conceptId }: WikiViewProps) {
  const { store, ready } = useWikiStore();
  const { openConcept, openGraph, openResearch, openEvidence, openSources } = useNavigation();

  const query = useStoreQuery<WikiData>(
    async () => {
      const [concept, concepts, relations, evidences, sources, changeSets, pages] =
        await Promise.all([
          store.getConcept(conceptId),
          store.getConcepts(),
          store.getRelations(),
          store.getEvidence(),
          store.getSources(),
          store.getChangeSets(),
          store.getPages(),
        ]);
      return { concept, concepts, relations, evidences, sources, changeSets, pages };
    },
    [store, conceptId],
    {
      concept: undefined,
      concepts: [],
      relations: [],
      evidences: [],
      sources: [],
      changeSets: [],
      pages: [],
    }
  );

  const { concept, concepts, relations, evidences, sources, changeSets, pages } = query.data;

  const [leftOpen, setLeftOpen] = useState(() => readOpen(LEFT_KEY, true));
  const [rightOpen, setRightOpen] = useState(() => readOpen(RIGHT_KEY, true));
  const panels = useSidePanels('board');
  const [cols, setCols] = useState(0);
  const [layout, setLayout] = useState<BoardLayout | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [lag, setLag] = useState({ x: 0, y: 0 });
  const [settling, setSettling] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef(cols);
  colsRef.current = cols;
  const panValueRef = useRef(pan);
  panValueRef.current = pan;
  const panDragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const panVelRef = useRef({ x: 0, y: 0 });
  const lagPosRef = useRef({ x: 0, y: 0 });
  const lagVelRef = useRef({ x: 0, y: 0 });
  const animRafRef = useRef<number | null>(null);
  const layoutRef = useRef<BoardLayout | null>(null);
  layoutRef.current = layout;
  const layoutConceptRef = useRef<Id | null>(null);
  const cancelEditRef = useRef(false);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    kind: 'move' | 'resize';
    moved: boolean;
  } | null>(null);

  const cards = useMemo(() => (concept ? buildCards(concept) : []), [concept]);

  // 整理时的弹性回落状态：给卡片加一点延迟与回弹
  const settleTimerRef = useRef<number | null>(null);
  const reflowTimerRef = useRef<number | null>(null);
  const triggerSettle = (): void => {
    setSettling(true);
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      setSettling(false);
      settleTimerRef.current = null;
    }, 900);
  };

  // 概念切换时重置布局、画布平移与编辑态
  useEffect(() => {
    layoutConceptRef.current = null;
    setLayout(null);
    setEditingId(null);
    setActiveDragId(null);
    panValueRef.current = { x: 0, y: 0 };
    setPan({ x: 0, y: 0 });
    panVelRef.current = { x: 0, y: 0 };
    panDragRef.current = null;
    lagPosRef.current = { x: 0, y: 0 };
    lagVelRef.current = { x: 0, y: 0 };
    setLag({ x: 0, y: 0 });
  }, [conceptId]);

  // 测量画布宽度换算网格列数（概念加载完成、画布挂载后重新测量）
  const hasConcept = Boolean(concept);
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const update = (): void => {
      const width = element.getBoundingClientRect().width;
      setCols(Math.max(8, Math.floor((width - PAD * 2) / CELL)));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasConcept]);

  // 初始化或读取持久化布局
  useEffect(() => {
    if (!concept || cards.length === 0 || cols === 0) return;
    if (layoutConceptRef.current === concept.id) return;
    layoutConceptRef.current = concept.id;
    const stored = readStoredLayout(concept.id);
    setLayout(stored ? normalizeLayout(stored, cols) : buildLayout(cards, cols, 'double'));
  }, [concept, cards, cols]);

  // 左右栏收起/展开导致列数变化时，等侧栏过渡结束后自动整理，并带弹性落位
  const prevColsRef = useRef(0);
  useEffect(() => {
    if (cols === 0) return;
    const previousCols = prevColsRef.current;
    prevColsRef.current = cols;
    if (previousCols === 0 || previousCols === cols) return;
    if (reflowTimerRef.current !== null) window.clearTimeout(reflowTimerRef.current);
    reflowTimerRef.current = window.setTimeout(() => {
      reflowTimerRef.current = null;
      const current = layoutRef.current;
      if (!current) return;
      const next = buildLayout(cards, cols, current.mode);
      setLayout(next);
      if (concept) persistLayout(concept.id, next);
      triggerSettle();
    }, 220);
  }, [cols, cards, concept]);

  // 新出现的卡片（如导入更新后）追加到画布底部
  useEffect(() => {
    if (!layout || cards.length === 0) return;
    const missing = cards.filter((card) => !layout.cards[card.id]);
    if (missing.length === 0) return;
    setLayout((previous) => {
      if (!previous) return previous;
      const nextCards = { ...previous.cards };
      let bottom = 0;
      for (const item of Object.values(nextCards)) bottom = Math.max(bottom, item.y + item.h);
      const { width } = columnWidth(cols, previous.mode);
      for (const card of missing) {
        const height = estimateHeight(card, width);
        nextCards[card.id] = { x: 0, y: bottom, w: width, h: height, rot: 0 };
        bottom += height + GAP;
      }
      return { ...previous, cards: nextCards };
    });
  }, [cards, layout, cols]);

  const evidenceById = useMemo(() => {
    const map = new Map<Id, Evidence>();
    for (const evidence of evidences) map.set(evidence.id, evidence);
    for (const changeSet of changeSets) {
      for (const evidence of changeSet.newEvidence) {
        if (!map.has(evidence.id)) map.set(evidence.id, evidence);
      }
    }
    return map;
  }, [evidences, changeSets]);

  const sourceSegment = useMemo(() => {
    const map = new Map<Id, { source: Source; label: string }>();
    for (const source of sources) {
      for (const segment of source.segments) {
        map.set(segment.id, { source, label: segment.label });
      }
    }
    return map;
  }, [sources]);

  const conceptEvidence = useMemo(() => {
    if (!concept) return [] as Evidence[];
    const ids: Id[] = [];
    const add = (id: Id): void => {
      if (!ids.includes(id)) ids.push(id);
    };
    for (const relation of relations) {
      if (relation.from !== concept.id && relation.to !== concept.id) continue;
      for (const evidenceId of relation.evidenceIds) add(evidenceId);
    }
    for (const changeSet of changeSets) {
      if (changeSet.conceptId !== concept.id || changeSet.status !== 'confirmed') continue;
      for (const evidence of changeSet.newEvidence) add(evidence.id);
    }
    return ids
      .map((id) => evidenceById.get(id))
      .filter((evidence): evidence is Evidence => Boolean(evidence));
  }, [concept, relations, changeSets, evidenceById]);

  const usedInPages = useMemo(() => {
    if (!concept) return [] as ResearchPage[];
    const terms = [concept.name, ...concept.aliases]
      .map((term) => term.normalize('NFKC').toLowerCase().replace(/\s+/gu, ''))
      .filter(Boolean);
    return pages.filter((page) =>
      page.blocks.some((block) => {
        if (block.kind === 'conceptEmbed') return block.conceptId === concept.id;
        const text =
          block.kind === 'paragraph' || block.kind === 'note'
            ? block.text
            : block.kind === 'exercise'
              ? `${block.question} ${block.explanation}`
              : block.kind === 'compare'
                ? `${block.title} ${block.rows.map((row) => `${row.left} ${row.right}`).join(' ')}`
                : block.kind === 'experiment'
                  ? `${block.title} ${block.observation ?? ''}`
                  : '';
        const normalized = text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
        return terms.some((term) => normalized.includes(term));
      })
    );
  }, [concept, pages]);

  const usedInMentions = useMemo(() => {
    if (!concept) return 0;
    let total = 0;
    for (const source of sources) {
      for (const segment of source.segments) {
        total += findMentions(segment.text, [concept]).length;
      }
    }
    return total;
  }, [concept, sources]);

  const neighbors = useMemo(() => {
    if (!concept) return [] as Array<{ concept: Concept; label: string }>;
    const conceptById = new Map(concepts.map((item) => [item.id, item]));
    const map = new Map<Id, { concept: Concept; labels: string[] }>();
    for (const relation of relations) {
      if (relation.from !== concept.id && relation.to !== concept.id) continue;
      const otherId = relation.from === concept.id ? relation.to : relation.from;
      const other = conceptById.get(otherId);
      if (!other) continue;
      const entry = map.get(otherId) ?? { concept: other, labels: [] };
      const label = RELATION_LABEL[relation.kind];
      if (!entry.labels.includes(label)) entry.labels.push(label);
      map.set(otherId, entry);
    }
    return Array.from(map.values())
      .map((entry) => ({ concept: entry.concept, label: entry.labels.join('/') }))
      .sort((a, b) => a.concept.name.localeCompare(b.concept.name, 'zh-CN'));
  }, [concept, concepts, relations]);

  const applyMode = (mode: LayoutMode): void => {
    if (!concept || cards.length === 0 || cols === 0) return;
    const next = buildLayout(cards, cols, mode);
    setLayout(next);
    persistLayout(concept.id, next);
    triggerSettle();
  };

  const startEdit = (card: BoardCardModel): void => {
    cancelEditRef.current = false;
    setEditingId(card.id);
    setDraft(card.body ?? '');
  };

  const commitEdit = async (card: BoardCardModel): Promise<void> => {
    if (!concept || editingId !== card.id) return;
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    const nextText = draft.trim();
    const source = card.source;
    const sectionIndex = source.kind === 'section' ? source.index : -1;
    const currentText =
      source.kind === 'summary'
        ? concept.wiki.summary
        : sectionIndex >= 0
          ? (concept.wiki.sections[sectionIndex]?.body ?? '')
          : '';
    setEditingId(null);
    if (nextText === currentText) return;
    const now = new Date().toISOString();
    const nextConcept: Concept =
      source.kind === 'summary'
        ? {
            ...concept,
            wiki: {
              ...concept.wiki,
              summary: nextText,
              revision: concept.wiki.revision + 1,
              updatedAt: now,
              updatedBy: 'user',
            },
          }
        : {
            ...concept,
            wiki: {
              ...concept.wiki,
              sections: concept.wiki.sections.map((section, index) =>
                index === sectionIndex ? { ...section, body: nextText } : section
              ),
              revision: concept.wiki.revision + 1,
              updatedAt: now,
              updatedBy: 'user',
            },
          };
    await store.putConcept(nextConcept);
  };

  const onCardPointerDown = (event: ReactPointerEvent<HTMLDivElement>, cardId: string): void => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest('button, a, input, textarea, select, iframe, label, [data-nodrag]')) return;
    if (editingId === cardId) return;
    const position = layout?.cards[cardId];
    if (!position) return;
    panVelRef.current = { x: 0, y: 0 };
    dragRef.current = {
      id: cardId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: position.x,
      origY: position.y,
      origW: position.w,
      origH: position.h,
      kind: 'move',
      moved: false,
    };
  };

  const onResizePointerDown = (event: ReactPointerEvent<HTMLButtonElement>, cardId: string): void => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const position = layout?.cards[cardId];
    if (!position) return;
    panVelRef.current = { x: 0, y: 0 };
    dragRef.current = {
      id: cardId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: position.x,
      origY: position.y,
      origW: position.w,
      origH: position.h,
      kind: 'resize',
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onCardPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved && drag.kind === 'move') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.moved = true;
    setActiveDragId(drag.id);
    const dxCells = Math.round(dx / CELL);
    const dyCells = Math.round(dy / CELL);
    setLayout((previous) => {
      if (!previous) return previous;
      const card = previous.cards[drag.id];
      if (!card) return previous;
      if (drag.kind === 'move') {
        const maxX = Math.max(0, cols - card.w);
        const moved = {
          ...card,
          x: Math.min(maxX, Math.max(0, drag.origX + dxCells)),
          y: Math.max(0, drag.origY + dyCells),
        };
        return {
          ...previous,
          cards: resolveCollisions({ ...previous.cards, [drag.id]: moved }, drag.id, cols),
        };
      }
      const maxWidth = Math.max(8, cols - card.x);
      const resized = {
        ...card,
        w: Math.min(maxWidth, Math.max(8, drag.origW + dxCells)),
        h: Math.min(60, Math.max(5, drag.origH + dyCells)),
      };
      return {
        ...previous,
        cards: resolveCollisions({ ...previous.cards, [drag.id]: resized }, drag.id, cols),
      };
    });
  };

  const onCardPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setActiveDragId(null);
    if (drag.moved && concept && layoutRef.current) {
      persistLayout(concept.id, layoutRef.current);
    }
  };

  // 画布平移范围：至少保留 96px 内容可见，支持上下左右任意拖动
  const clampPan = (point: { x: number; y: number }): { x: number; y: number } => {
    const wrap = canvasRef.current;
    const viewW = wrap?.clientWidth ?? 0;
    const viewH = wrap?.clientHeight ?? 0;
    const contentW = PAD * 2 + Math.max(colsRef.current, 8) * CELL;
    let maxH = 0;
    const current = layoutRef.current;
    if (current) {
      for (const item of Object.values(current.cards)) maxH = Math.max(maxH, item.y + item.h);
    }
    const contentH = PAD * 2 + maxH * CELL;
    const keep = 96;
    const minX = keep - contentW;
    const maxX = viewW - keep;
    const minY = keep - contentH;
    const maxY = viewH - keep;
    return {
      x: Math.min(Math.max(minX, point.x), Math.max(minX, maxX)),
      y: Math.min(Math.max(minY, point.y), Math.max(minY, maxY)),
    };
  };

  // 画布惯性 + 卡片延迟跟随（拖动画布时卡片像被轻轻带着走，松手后缓缓回弹）
  const tickPan = (): void => {
    const dragging = panDragRef.current !== null;
    if (!dragging) {
      const velocity = panVelRef.current;
      if (Math.abs(velocity.x) > 0.08 || Math.abs(velocity.y) > 0.08) {
        const previous = panValueRef.current;
        const next = clampPan({ x: previous.x + velocity.x, y: previous.y + velocity.y });
        const movedX = next.x - previous.x;
        const movedY = next.y - previous.y;
        if (movedX === 0) velocity.x = 0;
        if (movedY === 0) velocity.y = 0;
        velocity.x *= 0.86;
        velocity.y *= 0.86;
        panValueRef.current = next;
        setPan(next);
        lagVelRef.current.x -= movedX * 0.22;
        lagVelRef.current.y -= movedY * 0.22;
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
    lp.x = Math.max(-18, Math.min(18, lp.x + lv.x));
    lp.y = Math.max(-18, Math.min(18, lp.y + lv.y));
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
      panDragRef.current === null &&
      (Math.abs(panVelRef.current.x) > 0.08 || Math.abs(panVelRef.current.y) > 0.08);
    if (!settled || inertia || panDragRef.current !== null) {
      animRafRef.current = requestAnimationFrame(tickPan);
    } else {
      animRafRef.current = null;
    }
  };

  const ensurePanAnim = (): void => {
    if (animRafRef.current === null) {
      animRafRef.current = requestAnimationFrame(tickPan);
    }
  };

  useEffect(() => {
    return () => {
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      if (reflowTimerRef.current !== null) window.clearTimeout(reflowTimerRef.current);
    };
  }, []);

  const onCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    if ((event.target as Element).closest('.board-card')) return;
    const element = event.currentTarget;
    panDragRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    panVelRef.current = { x: 0, y: 0 };
    element.setPointerCapture(event.pointerId);
    setPanning(true);
    ensurePanAnim();
  };

  const onCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (dx === 0 && dy === 0) return;
    const previous = panValueRef.current;
    const next = clampPan({ x: previous.x + dx, y: previous.y + dy });
    const movedX = next.x - previous.x;
    const movedY = next.y - previous.y;
    panValueRef.current = next;
    setPan(next);
    panVelRef.current = { x: movedX * 0.65, y: movedY * 0.65 };
    lagVelRef.current.x -= movedX * 0.22;
    lagVelRef.current.y -= movedY * 0.22;
    ensurePanAnim();
  };

  const endCanvasPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    panDragRef.current = null;
    if (event.type === 'pointercancel') panVelRef.current = { x: 0, y: 0 };
    setPanning(false);
    ensurePanAnim();
  };

  const onCanvasWheel = (event: ReactWheelEvent<HTMLDivElement>): void => {
    const dx = -event.deltaX;
    const dy = -event.deltaY;
    if (dx === 0 && dy === 0) return;
    const previous = panValueRef.current;
    const next = clampPan({ x: previous.x + dx, y: previous.y + dy });
    panValueRef.current = next;
    setPan(next);
    lagVelRef.current.x -= dx * 0.1;
    lagVelRef.current.y -= dy * 0.1;
    ensurePanAnim();
  };

  const rotateCard = (cardId: string): void => {
    if (!concept) return;
    setLayout((previous) => {
      if (!previous) return previous;
      const card = previous.cards[cardId];
      if (!card) return previous;
      const next: BoardLayout = {
        ...previous,
        cards: {
          ...previous.cards,
          [cardId]: { ...card, rot: (card.rot + 90) % 360 },
        },
      };
      persistLayout(concept.id, next);
      return next;
    });
  };

  const toggleLeft = (value: boolean): void => {
    setLeftOpen(value);
    writeOpen(LEFT_KEY, value);
  };

  const toggleRight = (value: boolean): void => {
    setRightOpen(value);
    writeOpen(RIGHT_KEY, value);
  };

  if (!ready || (query.loading && !concept)) {
    return (
      <div className="board-page board-page--state">
        <p className="fg-state-text">加载中…</p>
      </div>
    );
  }

  if (!concept) {
    return (
      <div className="board-page board-page--state">
        <div>
          <h1>未找到概念</h1>
          <p>
            <a className="wiki-btn wiki-btn--primary" href="#/graph">
              打开知识图谱
            </a>
          </p>
        </div>
      </div>
    );
  }

  const resources = concept.wiki.resources ?? [];
  const localResources = resources.filter((resource) => resource.kind === 'local');
  const linkResources = resources.filter((resource) => resource.kind !== 'local');

  let canvasHeight = 0;
  if (layout) {
    for (const item of Object.values(layout.cards)) {
      canvasHeight = Math.max(canvasHeight, item.y + item.h);
    }
  }

  const renderCardContent = (card: BoardCardModel) => {
    if (card.type === 'text') {
      if (editingId === card.id) {
        return (
          <textarea
            className="board-edit"
            aria-label="编辑卡片内容"
            value={draft}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => void commitEdit(card)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                cancelEditRef.current = true;
                setEditingId(null);
              } else if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
        );
      }
      return (
        <div className="board-text" title="双击编辑">
          {card.heading ? (
            <h3 className="board-card__heading">
              <InlineText text={card.heading} concepts={concepts} onOpenConcept={openConcept} />
            </h3>
          ) : null}
          {card.body ? (
            <p className="board-card__body">
              <InlineText text={card.body} concepts={concepts} onOpenConcept={openConcept} />
            </p>
          ) : null}
          {card.blocks && card.blocks.length > 0 ? (
            <WikiBlocks blocks={card.blocks} concepts={concepts} onOpenConcept={openConcept} />
          ) : null}
        </div>
      );
    }

    const block = card.block;
    if (!block) return null;

    const withChrome = (interactive: ReactNode): ReactNode => {
      if (!card.heading && !card.body && !card.blocksBefore?.length && !card.blocksAfter?.length) {
        return interactive;
      }
      return (
        <div className="board-card__stack">
          {card.heading ? (
            <h3 className="board-card__heading">
              <InlineText text={card.heading} concepts={concepts} onOpenConcept={openConcept} />
            </h3>
          ) : null}
          {card.body ? (
            <p className="board-card__body">
              <InlineText text={card.body} concepts={concepts} onOpenConcept={openConcept} />
            </p>
          ) : null}
          {card.blocksBefore && card.blocksBefore.length > 0 ? (
            <WikiBlocks blocks={card.blocksBefore} concepts={concepts} onOpenConcept={openConcept} />
          ) : null}
          <div className="board-card__interactive">{interactive}</div>
          {card.blocksAfter && card.blocksAfter.length > 0 ? (
            <WikiBlocks blocks={card.blocksAfter} concepts={concepts} onOpenConcept={openConcept} />
          ) : null}
        </div>
      );
    };

    if (card.type === 'dynamic' && block.kind === 'functionLab') {
      return withChrome(<FunctionLab demo={block.demo} />);
    }
    if (card.type === 'youtube' && block.kind === 'youtube') {
      return withChrome(
        <YouTubeEmbed
          videoId={block.videoId}
          title={block.title}
          channel={block.channel}
          url={block.url}
        />
      );
    }
    if (card.type === 'code' && block.kind === 'notebook') {
      const cells = [block, ...(card.extraBlocks ?? [])].filter(
        (item): item is Extract<WikiBlock, { kind: 'notebook' }> => item.kind === 'notebook'
      );
      const content =
        cells.length === 1 ? (
          <NotebookCell
            language={cells[0].language}
            code={cells[0].code}
            title={cells[0].title}
            runnable={cells[0].runnable}
          />
        ) : (
          <div className="board-card__code-stack">
            {cells.map((cell, index) => (
              <NotebookCell
                key={`${card.id}-${index}`}
                language={cell.language}
                code={cell.code}
                title={cell.title}
                runnable={cell.runnable}
              />
            ))}
          </div>
        );
      return withChrome(content);
    }
    if (card.type === 'image' && block.kind === 'image') {
      return (
        <div className="board-img-wrap">
          <div className="board-img-frame">
            <img className="board-img" src={block.src} alt={block.alt} draggable={false} />
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div
      className={`board-page${leftOpen ? '' : ' board-page--left-closed'}${
        rightOpen ? '' : ' board-page--right-closed'
      }`}
    >
      <WikiPanelHost />

      <aside
        className={`side-panel side-panel--left${leftOpen ? '' : ' side-panel--closed'}${
          panels.left.dragging ? ' side-panel--resizing' : ''
        }`}
        style={leftOpen ? { width: panels.left.width, flexBasis: panels.left.width } : undefined}
      >
        <ConceptTree
          concepts={concepts}
          activeId={concept.id}
          onOpenConcept={(nextId) => openConcept(nextId)}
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

      <main className="board-main">
        <header className="board-head">
          <div className="board-head__tools board-head__tools--left">
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/ask';
              }}
            >
              问答
            </button>
            <button type="button" onClick={() => openGraph()}>
              图谱
            </button>
          </div>
          <div className="board-head__title">
            <h1>{concept.name}</h1>
          </div>
          <div className="board-head__tools board-head__tools--right">
            <div className="board-tool-group" role="group" aria-label="卡片栏数">
              {(['single', 'double', 'triple'] as const).map((mode) => {
                const label = mode === 'single' ? '单栏' : mode === 'double' ? '双栏' : '三栏';
                const bars = mode === 'single' ? [2] : mode === 'double' ? [2, 9] : [2, 6.5, 11];
                const width = mode === 'single' ? 12 : mode === 'double' ? 5 : 3;
                return (
                  <button
                    key={mode}
                    type="button"
                    className={layout?.mode === mode ? 'is-active' : undefined}
                    aria-label={label}
                    title={label}
                    onClick={() => applyMode(mode)}
                  >
                    <svg className="board-layout-icon" viewBox="0 0 16 16" aria-hidden="true">
                      {bars.map((x) => (
                        <rect key={x} x={x} y="3" width={width} height="10" rx="1" />
                      ))}
                    </svg>
                  </button>
                );
              })}
            </div>
            <span className="board-tools__divider" aria-hidden="true" />
            <button type="button" onClick={() => applyMode(layout?.mode ?? 'double')}>
              整理
            </button>
          </div>
        </header>

        <div
          className={`board-canvas-wrap${panning ? ' is-panning' : ''}`}
          ref={canvasRef}
          style={{ backgroundPosition: `${16 + pan.x}px ${16 + pan.y}px` }}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={endCanvasPan}
          onPointerCancel={endCanvasPan}
          onWheel={onCanvasWheel}
        >
          {layout ? (
            <div
              className="board-canvas"
              style={{
                height: PAD * 2 + canvasHeight * CELL,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
              }}
            >
              <div
                className="board-cards-layer"
                style={{ transform: `translate3d(${lag.x}px, ${lag.y}px, 0)` }}
              >
              {cards.map((card, cardIndex) => {
                const position = layout.cards[card.id];
                if (!position) return null;
                const style = {
                  left: PAD + position.x * CELL,
                  top: PAD + position.y * CELL,
                  width: position.w * CELL - 8,
                  height: position.h * CELL - 8,
                  '--card-index': cardIndex,
                } as CSSProperties;
                return (
                  <div
                    key={`${concept.id}:${card.id}`}
                    className={`board-card board-card--${card.type}${
                      activeDragId === card.id ? ' is-dragging' : ''
                    }${editingId === card.id ? ' is-editing' : ''}${
                      settling ? ' is-settling' : ''
                    }`}
                    style={style}
                    data-card-id={card.id}
                    onDoubleClick={(event) => {
                      if (card.type !== 'text' || editingId === card.id) return;
                      if ((event.target as Element).closest('button, a')) return;
                      startEdit(card);
                    }}
                    onPointerDown={(event) => onCardPointerDown(event, card.id)}
                    onPointerMove={onCardPointerMove}
                    onPointerUp={onCardPointerUp}
                    onPointerCancel={onCardPointerUp}
                  >
                    <div
                      className="board-card__content"
                      style={
                        card.type === 'image' && position.rot
                          ? position.rot % 180 === 90
                            ? {
                                width: position.h * CELL - 8,
                                height: position.w * CELL - 8,
                                position: 'absolute',
                                left: '50%',
                                top: '50%',
                                transform: 'translate(-50%, -50%) rotate(90deg)',
                              }
                            : { transform: `rotate(${position.rot}deg)` }
                          : undefined
                      }
                    >
                      {renderCardContent(card)}
                    </div>
                    {card.type === 'image' ? (
                      <button
                        type="button"
                        className="board-card__btn board-card__rotate"
                        aria-label="旋转 90 度"
                        onClick={(event) => {
                          event.stopPropagation();
                          rotateCard(card.id);
                        }}
                      >
                        ⟳
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="board-card__resize"
                      aria-label="调整卡片大小"
                      data-nodrag
                      onPointerDown={(event) => onResizePointerDown(event, card.id)}
                    />
                  </div>
                );
              })}
              </div>
            </div>
          ) : null}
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
            <span className="side-panel__title">引用与索引</span>
            <button
              type="button"
              className="side-panel__icon"
              onClick={() => toggleRight(false)}
              aria-label="收起引用栏"
            >
              ›
            </button>
          </div>

          <div className="rail-scroll">
            <section className="rail-section">
              <h3>文件</h3>
              {localResources.length === 0 ? (
                <p className="side-empty">暂无</p>
              ) : (
                <ul className="rail-list">
                  {localResources.map((resource) => (
                    <ResourceRow
                      key={resource.id}
                      resource={resource}
                      onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="rail-section">
              <h3>链接</h3>
              {linkResources.length === 0 ? (
                <p className="side-empty">暂无</p>
              ) : (
                <ul className="rail-list">
                  {linkResources.map((resource) => (
                    <ResourceRow
                      key={resource.id}
                      resource={resource}
                      onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="rail-section">
              <h3>引用 {conceptEvidence.length}</h3>
              {conceptEvidence.length === 0 ? (
                <p className="side-empty">暂无</p>
              ) : (
                <ul className="rail-list">
                  {conceptEvidence.map((evidence) => {
                    const info = sourceSegment.get(evidence.segmentId);
                    return (
                      <li key={evidence.id}>
                        <button
                          type="button"
                          className="rail-quote"
                          onClick={() => openEvidence(evidence.id, 'wiki')}
                        >
                          <span className="rail-quote__text">{evidence.quote}</span>
                          <span className="rail-row__meta">
                            {info ? `${info.source.title} · ${info.label}` : evidence.segmentId}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rail-section">
              <h3>索引</h3>
              {neighbors.length > 0 ? (
                <div className="rail-chips">
                  {neighbors.map(({ concept: neighbor, label }) => (
                    <button
                      key={neighbor.id}
                      type="button"
                      className="rail-chip"
                      title={label}
                      onClick={() => openConcept(neighbor.id)}
                    >
                      {neighbor.name}
                    </button>
                  ))}
                </div>
              ) : null}
              {usedInPages.length > 0 ? (
                <ul className="rail-list">
                  {usedInPages.map((page) => (
                    <li key={page.id}>
                      <button type="button" className="rail-row" onClick={() => openResearch(page.id)}>
                        <span className="rail-row__title">{page.title}</span>
                        <span className="rail-row__meta">研究页</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {usedInMentions > 0 ? (
                <button type="button" className="rail-more" onClick={() => openSources()}>
                  资料提及 {usedInMentions} 处
                </button>
              ) : null}
              {neighbors.length === 0 && usedInPages.length === 0 && usedInMentions === 0 ? (
                <p className="side-empty">暂无</p>
              ) : null}
            </section>
          </div>
        </div>
        <div
          className="side-panel__resize"
          aria-label="调整引用栏宽度"
          {...panels.right.resizerProps}
        />
      </aside>
      {!rightOpen ? (
        <button
          type="button"
          className="side-tab side-tab--right"
          aria-label="展开引用栏"
          onClick={() => toggleRight(true)}
        >
          ‹
        </button>
      ) : null}
    </div>
  );
}

export function WikiView(props: WikiViewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <WikiBoardInner {...props} />
    </WikiStoreBoundary>
  );
}
