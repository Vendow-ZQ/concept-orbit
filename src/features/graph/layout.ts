// 确定性 SVG 布局（不引入 d3）：以中心概念为原点，按关系类别分区、按方向排序、按环分层。
// 纯函数：同一输入必得同一输出，便于单测与筛选时保持坐标不变。

import type { Id, RelationKind } from '../../contracts';

export interface LayoutNodeInput {
  id: Id;
  name: string;
}

export interface LayoutEdgeInput {
  id: Id;
  from: Id;
  to: Id;
  kind: RelationKind;
}

export interface LayoutInput {
  centerId: Id;
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
}

export interface LayoutNode {
  id: Id;
  name: string;
  isCenter: boolean;
  x: number;
  y: number;
  radius: number;
  zone: RelationKind | 'center';
  ring: number;
}

export interface LayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface LayoutResult {
  nodes: LayoutNode[];
  bounds: LayoutBounds;
  viewBox: string;
  width: number;
  height: number;
}

export const CENTER_RADIUS = 34;
export const NODE_RADIUS = 24;

const KIND_ORDER: RelationKind[] = ['prereq', 'applies', 'related'];
const DIRECTION_ORDER: Record<'incoming' | 'outgoing' | 'undirected', number> = {
  incoming: 0,
  outgoing: 1,
  undirected: 2,
};
// SVG 坐标系：0° 朝右，90° 朝下
const SECTOR_CENTER_DEG: Record<RelationKind, number> = {
  prereq: 180, // 左：前置（上游）
  applies: 0, // 右：应用（下游）
  related: 90, // 下：相关
};
const RING_SPECS = [
  { rx: 236, ry: 146 },
  { rx: 312, ry: 196 },
  { rx: 388, ry: 246 },
];
const PER_RING = 3;
const LABEL_FONT_SIZE = 13;
const LABEL_GAP = 8;
const LABEL_LINE_HEIGHT = 18;
const PADDING = 30;
const MIN_WIDTH = 520;
const MIN_HEIGHT = 300;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function estimateLabelWidth(text: string, fontSize = LABEL_FONT_SIZE): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    // CJK / 全角字符按字号估算，拉丁字符按约 0.58 字号估算
    width += code > 0x2e80 ? fontSize : fontSize * 0.58;
  }
  return Math.ceil(width);
}

type CenterDirection = 'incoming' | 'outgoing' | 'undirected';

function directionFromCenter(edge: LayoutEdgeInput, centerId: Id): CenterDirection {
  if (edge.kind === 'related') return 'undirected';
  return edge.from === centerId ? 'outgoing' : 'incoming';
}

interface NeighborPlan {
  id: Id;
  name: string;
  zone: RelationKind;
  direction: CenterDirection;
}

function planNeighbor(
  id: Id,
  name: string,
  edges: LayoutEdgeInput[],
  centerId: Id
): NeighborPlan {
  const connecting = edges
    .filter(
      (edge) =>
        (edge.from === centerId && edge.to === id) || (edge.to === centerId && edge.from === id)
    )
    .slice()
    .sort((a, b) => {
      const kindDiff = KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
      if (kindDiff !== 0) return kindDiff;
      const dirDiff =
        DIRECTION_ORDER[directionFromCenter(a, centerId)] -
        DIRECTION_ORDER[directionFromCenter(b, centerId)];
      if (dirDiff !== 0) return dirDiff;
      return compare(a.id, b.id);
    });

  const primary = connecting[0];
  if (!primary) {
    return { id, name, zone: 'related', direction: 'undirected' };
  }
  return {
    id,
    name,
    zone: primary.kind,
    direction: directionFromCenter(primary, centerId),
  };
}

function assignSectorPositions(
  plans: NeighborPlan[],
  zone: RelationKind
): Array<{ id: Id; x: number; y: number; ring: number }> {
  const sorted = plans.slice().sort((a, b) => {
    const dirDiff = DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction];
    if (dirDiff !== 0) return dirDiff;
    return compare(a.name, b.name) || compare(a.id, b.id);
  });

  const ringCount = Math.ceil(sorted.length / PER_RING);
  const stepDeg = zone === 'related' ? 34 : 30;
  const result: Array<{ id: Id; x: number; y: number; ring: number }> = [];
  let cursor = 0;

  for (let ring = 0; ring < ringCount; ring += 1) {
    const remaining = sorted.length - cursor;
    const ringsLeft = ringCount - ring;
    const size = Math.ceil(remaining / ringsLeft);
    const ringItems = sorted.slice(cursor, cursor + size);
    const base = RING_SPECS[Math.min(ring, RING_SPECS.length - 1)];
    const extraRing = Math.max(0, ring - (RING_SPECS.length - 1));
    const rx = base.rx + extraRing * 76;
    const ry = base.ry + extraRing * 50;

    ringItems.forEach((item, indexInRing) => {
      const offsetIndex = indexInRing - (ringItems.length - 1) / 2;
      const angleDeg = SECTOR_CENTER_DEG[zone] + offsetIndex * stepDeg;
      const rad = (angleDeg * Math.PI) / 180;
      result.push({
        id: item.id,
        x: round2(Math.cos(rad) * rx),
        y: round2(Math.sin(rad) * ry),
        ring,
      });
    });

    cursor += size;
  }

  return result;
}

export function computeLayout(input: LayoutInput): LayoutResult {
  const centerId = input.centerId;
  const nodeMap = new Map<Id, LayoutNodeInput>();
  for (const node of input.nodes) {
    if (!nodeMap.has(node.id)) nodeMap.set(node.id, node);
  }
  const centerInput = nodeMap.get(centerId);
  if (!centerInput) {
    return {
      nodes: [],
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
      viewBox: '0 0 0 0',
      width: 0,
      height: 0,
    };
  }

  const neighborIds: Id[] = [];
  const seenNeighbor = new Set<Id>();
  for (const node of nodeMap.values()) {
    if (node.id === centerId || seenNeighbor.has(node.id)) continue;
    seenNeighbor.add(node.id);
    neighborIds.push(node.id);
  }

  const plans = neighborIds.map((id) =>
    planNeighbor(id, nodeMap.get(id)?.name ?? id, input.edges, centerId)
  );

  const positions = new Map<Id, { x: number; y: number; ring: number; zone: RelationKind }>();
  for (const kind of KIND_ORDER) {
    const group = plans.filter((plan) => plan.zone === kind);
    for (const placed of assignSectorPositions(group, kind)) {
      positions.set(placed.id, { ...placed, zone: kind });
    }
  }

  const outNodes: LayoutNode[] = [
    {
      id: centerId,
      name: centerInput.name,
      isCenter: true,
      x: 0,
      y: 0,
      radius: CENTER_RADIUS,
      zone: 'center',
      ring: 0,
    },
  ];

  const orderedNeighbors = plans.slice().sort((a, b) => {
    const zoneDiff = KIND_ORDER.indexOf(a.zone) - KIND_ORDER.indexOf(b.zone);
    if (zoneDiff !== 0) return zoneDiff;
    const dirDiff = DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction];
    if (dirDiff !== 0) return dirDiff;
    return compare(a.name, b.name) || compare(a.id, b.id);
  });

  for (const plan of orderedNeighbors) {
    const pos = positions.get(plan.id);
    if (!pos) continue;
    outNodes.push({
      id: plan.id,
      name: plan.name,
      isCenter: false,
      x: pos.x,
      y: pos.y,
      radius: NODE_RADIUS,
      zone: pos.zone,
      ring: pos.ring,
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of outNodes) {
    const half = Math.max(node.radius, estimateLabelWidth(node.name) / 2);
    minX = Math.min(minX, node.x - half);
    maxX = Math.max(maxX, node.x + half);
    minY = Math.min(minY, node.y - node.radius - 4);
    maxY = Math.max(maxY, node.y + node.radius + LABEL_GAP + LABEL_LINE_HEIGHT);
  }

  let width = maxX - minX;
  let height = maxY - minY;
  if (width < MIN_WIDTH) {
    const extra = (MIN_WIDTH - width) / 2;
    minX -= extra;
    maxX += extra;
    width = MIN_WIDTH;
  }
  if (height < MIN_HEIGHT) {
    const extra = (MIN_HEIGHT - height) / 2;
    minY -= extra;
    maxY += extra;
    height = MIN_HEIGHT;
  }

  minX = Math.floor(minX - PADDING);
  minY = Math.floor(minY - PADDING);
  maxX = Math.ceil(maxX + PADDING);
  maxY = Math.ceil(maxY + PADDING);
  width = maxX - minX;
  height = maxY - minY;

  const bounds: LayoutBounds = { minX, minY, maxX, maxY, width, height };

  return {
    nodes: outNodes,
    bounds,
    viewBox: `${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`,
    width: bounds.width,
    height: bounds.height,
  };
}

export interface EdgeGeometryNode {
  id: Id;
  x: number;
  y: number;
  radius: number;
}

export interface EdgeGeometry {
  path: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  midX: number;
  midY: number;
  curved: boolean;
}

function trimTowards(
  from: { x: number; y: number },
  toward: { x: number; y: number },
  distance: number
): { x: number; y: number } {
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { x: from.x, y: from.y };
  const t = Math.min(distance / length, 0.45);
  return { x: from.x + dx * t, y: from.y + dy * t };
}

/**
 * 计算边路径：与中心相连的边走直线并裁剪到节点边缘；两个邻居之间的边向外侧弯曲，避免穿过中心。
 */
export function computeEdgeGeometry(
  edge: { from: Id; to: Id; kind: RelationKind },
  nodes: EdgeGeometryNode[],
  centerId: Id
): EdgeGeometry | null {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const from = nodeMap.get(edge.from);
  const to = nodeMap.get(edge.to);
  if (!from || !to) return null;
  if (from.x === to.x && from.y === to.y) return null;

  const touchesCenter = edge.from === centerId || edge.to === centerId;
  if (touchesCenter) {
    const start = trimTowards(from, to, from.radius + 3);
    const end = trimTowards(to, from, to.radius + 4);
    const midX = round2((start.x + end.x) / 2);
    const midY = round2((start.y + end.y) / 2);
    return {
      path: `M ${round2(start.x)} ${round2(start.y)} L ${round2(end.x)} ${round2(end.y)}`,
      startX: round2(start.x),
      startY: round2(start.y),
      endX: round2(end.x),
      endY: round2(end.y),
      midX,
      midY,
      curved: false,
    };
  }

  // 邻居之间的边：控制点背离原点（中心）方向弯曲
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const midLength = Math.hypot(mid.x, mid.y);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const edgeLength = Math.hypot(dx, dy) || 1;
  let nx: number;
  let ny: number;
  if (midLength > 12) {
    nx = mid.x / midLength;
    ny = mid.y / midLength;
  } else {
    // 两端几乎关于原点对称：取边方向的法线，统一朝屏幕上方弯
    nx = -dy / edgeLength;
    ny = dx / edgeLength;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
  }
  const bow = 86;
  const control = { x: mid.x + nx * bow, y: mid.y + ny * bow };
  const start = trimTowards(from, control, from.radius + 3);
  const end = trimTowards(to, control, to.radius + 4);
  // 二次贝塞尔曲线中点（t = 0.5）
  const curveMidX = round2(0.25 * start.x + 0.5 * control.x + 0.25 * end.x);
  const curveMidY = round2(0.25 * start.y + 0.5 * control.y + 0.25 * end.y);
  return {
    path: `M ${round2(start.x)} ${round2(start.y)} Q ${round2(control.x)} ${round2(control.y)} ${round2(end.x)} ${round2(end.y)}`,
    startX: round2(start.x),
    startY: round2(start.y),
    endX: round2(end.x),
    endY: round2(end.y),
    midX: curveMidX,
    midY: curveMidY,
    curved: true,
  };
}
