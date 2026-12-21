import { describe, expect, it } from 'vitest';
import type { RelationKind } from '../../../contracts';
import {
  computeEdgeGeometry,
  computeLayout,
  type LayoutInput,
  type LayoutNode,
} from '../layout';

function buildInput(counts: Record<RelationKind, number>): LayoutInput {
  const nodes = [{ id: 'center', name: '中心概念' }];
  const edges: LayoutInput['edges'] = [];
  (['prereq', 'applies', 'related'] as RelationKind[]).forEach((kind) => {
    for (let index = 0; index < counts[kind]; index += 1) {
      const id = `${kind}-${index}`;
      nodes.push({ id, name: `${kind}邻居${index}` });
      edges.push({ id: `e-${id}`, from: 'center', to: id, kind });
    }
  });
  return { centerId: 'center', nodes, edges };
}

function minPairDistance(nodes: LayoutNode[]): number {
  let min = Infinity;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const distance = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      min = Math.min(min, distance);
    }
  }
  return min;
}

describe('computeLayout 确定性布局', () => {
  it('同输入同输出（确定性）', () => {
    const input = buildInput({ prereq: 2, applies: 2, related: 2 });
    const first = computeLayout(input);
    const second = computeLayout(input);
    expect(first).toEqual(second);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('输入节点与边顺序变化不影响坐标', () => {
    const input = buildInput({ prereq: 2, applies: 1, related: 2 });
    const reversed: LayoutInput = {
      centerId: input.centerId,
      nodes: [...input.nodes].reverse(),
      edges: [...input.edges].reverse(),
    };
    const a = computeLayout(input);
    const b = computeLayout(reversed);
    const posA = new Map(a.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    for (const node of b.nodes) {
      expect({ x: node.x, y: node.y }).toEqual(posA.get(node.id));
    }
  });

  it('中心为原点，按类别分区：前置在左、应用在右、相关在下', () => {
    const result = computeLayout(buildInput({ prereq: 1, applies: 1, related: 1 }));
    const center = result.nodes.find((n) => n.id === 'center');
    expect(center).toMatchObject({ x: 0, y: 0, isCenter: true, zone: 'center' });

    const prereq = result.nodes.find((n) => n.id === 'prereq-0');
    const applies = result.nodes.find((n) => n.id === 'applies-0');
    const related = result.nodes.find((n) => n.id === 'related-0');
    expect(prereq?.x).toBeLessThan(0);
    expect(applies?.x).toBeGreaterThan(0);
    expect(related?.y).toBeGreaterThan(0);
  });

  it('5–8 个节点清晰可读：互不重叠且都在视图范围内', () => {
    for (const counts of [
      { prereq: 2, applies: 2, related: 1 }, // 6 个节点
      { prereq: 3, applies: 2, related: 2 }, // 8 个节点
    ]) {
      const result = computeLayout(buildInput(counts));
      expect(result.nodes).toHaveLength(
        1 + counts.prereq + counts.applies + counts.related
      );
      expect(minPairDistance(result.nodes)).toBeGreaterThan(60);
      for (const node of result.nodes) {
        expect(node.x - node.radius).toBeGreaterThanOrEqual(result.bounds.minX);
        expect(node.x + node.radius).toBeLessThanOrEqual(result.bounds.maxX);
        expect(node.y - node.radius).toBeGreaterThanOrEqual(result.bounds.minY);
        expect(node.y + node.radius).toBeLessThanOrEqual(result.bounds.maxY);
      }
      expect(result.viewBox).toBe(
        `${result.bounds.minX} ${result.bounds.minY} ${result.bounds.width} ${result.bounds.height}`
      );
    }
  });

  it('超过 8 个邻居仍保持确定性并分层摆放', () => {
    const input = buildInput({ prereq: 4, applies: 4, related: 4 });
    const first = computeLayout(input);
    const second = computeLayout(input);
    expect(first.nodes).toHaveLength(13);
    expect(first).toEqual(second);
    expect(first.nodes.some((node) => node.ring > 0)).toBe(true);
  });

  it('缺少中心节点时返回空布局', () => {
    const result = computeLayout({
      centerId: 'missing',
      nodes: [{ id: 'a', name: 'A' }],
      edges: [],
    });
    expect(result.nodes).toEqual([]);
    expect(result.width).toBe(0);
  });
});

describe('computeEdgeGeometry', () => {
  it('中心与邻居之间的边为裁剪后的直线', () => {
    const geometry = computeEdgeGeometry(
      { from: 'center', to: 'b', kind: 'prereq' },
      [
        { id: 'center', x: 0, y: 0, radius: 34 },
        { id: 'b', x: 200, y: 0, radius: 24 },
      ],
      'center'
    );
    expect(geometry?.curved).toBe(false);
    expect(geometry?.path.startsWith('M ')).toBe(true);
    expect(geometry?.path).toContain(' L ');
    expect(geometry?.startX).toBeGreaterThan(34);
    expect(geometry?.endX).toBeLessThan(200 - 24);
  });

  it('邻居之间的边向外弯曲，不穿过中心', () => {
    const geometry = computeEdgeGeometry(
      { from: 'left', to: 'right', kind: 'related' },
      [
        { id: 'center', x: 0, y: 0, radius: 34 },
        { id: 'left', x: -200, y: 0, radius: 24 },
        { id: 'right', x: 200, y: 0, radius: 24 },
      ],
      'center'
    );
    expect(geometry?.curved).toBe(true);
    expect(geometry?.path).toContain(' Q ');
    expect(Math.abs(geometry?.midY ?? 0)).toBeGreaterThan(34);
  });

  it('端点缺失时返回 null', () => {
    expect(
      computeEdgeGeometry(
        { from: 'a', to: 'b', kind: 'related' },
        [{ id: 'a', x: 0, y: 0, radius: 24 }],
        'a'
      )
    ).toBeNull();
  });
});
