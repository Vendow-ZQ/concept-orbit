import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeConcept, makeEvidence, makeRelation, makeSource } from '../../../test/fixtures';
import { seedBundle } from '../../../seed';
import {
  computeNeighborhood,
  dedupeRelations,
  useNeighborhood,
} from '../useNeighborhood';
import { createSeedStore, createSmallGraphStore } from './graphTestUtils';

describe('dedupeRelations', () => {
  it('重复关系只出现一次，并合并证据与手动理由', () => {
    const relations = [
      makeRelation({ id: 'r1', from: 'a', to: 'b', kind: 'prereq', evidenceIds: ['e1'] }),
      makeRelation({
        id: 'r1-dup',
        from: 'a',
        to: 'b',
        kind: 'prereq',
        evidenceIds: ['e1', 'e2'],
        manualReason: '理由',
      }),
    ];
    const deduped = dedupeRelations(relations);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].evidenceIds).toEqual(['e1', 'e2']);
    expect(deduped[0].manualReason).toBe('理由');
  });

  it('related 忽略端点顺序去重，不同类别不合并', () => {
    const relations = [
      makeRelation({ id: 'r1', from: 'a', to: 'b', kind: 'related', evidenceIds: ['e1'] }),
      makeRelation({ id: 'r2', from: 'b', to: 'a', kind: 'related', evidenceIds: ['e2'] }),
      makeRelation({ id: 'r3', from: 'a', to: 'b', kind: 'prereq', evidenceIds: ['e3'] }),
    ];
    const deduped = dedupeRelations(relations);
    expect(deduped).toHaveLength(2);
    const related = deduped.find((item) => item.kind === 'related');
    expect(related?.evidenceIds).toEqual(['e1', 'e2']);
  });
});

describe('computeNeighborhood 邻居计算与方向', () => {
  it('只取一跳邻居，方向语义正确，重复关系只出现一次', async () => {
    const { store } = await createSmallGraphStore();
    const concepts = await store.getConcepts();
    const relations = await store.getRelations();
    const result = computeNeighborhood('a', concepts, relations, [], [], [], 'all');

    expect(result.center?.id).toBe('a');
    expect(result.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    // r1（去重后）、r2、r3、r4（邻居之间的 related）
    expect(result.edges).toHaveLength(4);
    expect(result.edges.filter((e) => e.from === 'a' && e.to === 'b')).toHaveLength(1);

    const r1 = result.edges.find((e) => e.id === 'r1');
    expect(r1?.direction).toBe('outgoing');
    expect(r1?.evidenceIds).toEqual(['ev-1', 'ev-3']);

    const r2 = result.edges.find((e) => e.id === 'r2');
    expect(r2?.direction).toBe('incoming');

    const r3 = result.edges.find((e) => e.id === 'r3');
    expect(r3?.direction).toBe('undirected');

    const r4 = result.edges.find((e) => e.id === 'r4');
    expect(r4?.direction).toBe('undirected');

    // 与中心无关的 r5 不出现
    expect(result.edges.some((e) => e.id === 'r5')).toBe(false);
  });

  it('邻居之间的有向关系标记为 lateral', () => {
    const concepts = [
      makeConcept({ id: 'a', name: 'A' }),
      makeConcept({ id: 'b', name: 'B' }),
      makeConcept({ id: 'd', name: 'D' }),
    ];
    const relations = [
      makeRelation({ id: 'r1', from: 'a', to: 'b', kind: 'related', evidenceIds: [] }),
      makeRelation({ id: 'r2', from: 'a', to: 'd', kind: 'related', evidenceIds: [] }),
      makeRelation({ id: 'r3', from: 'b', to: 'd', kind: 'prereq', evidenceIds: [] }),
    ];
    const result = computeNeighborhood('a', concepts, relations, [], [], [], 'all');
    expect(result.edges.find((e) => e.id === 'r3')?.direction).toBe('lateral');
  });

  it('筛选只隐藏元素，不改变节点坐标', async () => {
    const { store } = await createSmallGraphStore();
    const concepts = await store.getConcepts();
    const relations = await store.getRelations();
    const all = computeNeighborhood('a', concepts, relations, [], [], [], 'all');
    const coords = new Map(all.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));

    const prereq = computeNeighborhood('a', concepts, relations, [], [], [], 'prereq');
    expect(prereq.visibleEdges.map((e) => e.id)).toEqual(['r1']);
    expect(prereq.visibleNodes.map((n) => n.id).sort()).toEqual(['a', 'b']);
    for (const node of prereq.visibleNodes) {
      expect({ x: node.x, y: node.y }).toEqual(coords.get(node.id));
    }

    const applies = computeNeighborhood('a', concepts, relations, [], [], [], 'applies');
    expect(applies.visibleEdges.map((e) => e.id)).toEqual(['r2']);
    expect(applies.visibleNodes.map((n) => n.id).sort()).toEqual(['a', 'c']);
    for (const node of applies.visibleNodes) {
      expect({ x: node.x, y: node.y }).toEqual(coords.get(node.id));
    }

    const related = computeNeighborhood('a', concepts, relations, [], [], [], 'related');
    expect(related.visibleEdges.map((e) => e.id).sort()).toEqual(['r3', 'r4']);
    expect(related.visibleNodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'd']);
    for (const node of related.visibleNodes) {
      expect({ x: node.x, y: node.y }).toEqual(coords.get(node.id));
    }
  });

  it('种子 Softmax：包含一跳邻居与邻居间 related 边，在哪用过覆盖 CS336/CS329Z', () => {
    const result = computeNeighborhood(
      'softmax',
      seedBundle.concepts,
      seedBundle.relations,
      seedBundle.evidences,
      seedBundle.sources,
      seedBundle.pages,
      'all'
    );
    expect(result.center?.name).toBe('Softmax');
    expect(result.nodes.map((n) => n.name).sort()).toEqual(
      ['Attention', 'Logits', 'Softmax', '交叉熵损失', '温度采样', '语言模型'].sort()
    );
    // 6 个可见节点之间的诱导子图共 10 条边（含邻居间 related）
    expect(result.edges).toHaveLength(10);
    expect(result.edges.some((edge) => edge.kind === 'related')).toBe(true);
    expect(result.usages.some((item) => item.course === 'CS336')).toBe(true);
    expect(result.usages.some((item) => item.course === 'CS329Z')).toBe(true);
    expect(result.usages.every((item) => !item.missing)).toBe(true);
  });

  it('证据缺失时在在哪用过中降级提示，不崩溃', () => {
    const concepts = [makeConcept({ id: 'x', name: 'X' }), makeConcept({ id: 'y', name: 'Y' })];
    const relations = [
      makeRelation({ id: 'rx', from: 'x', to: 'y', kind: 'related', evidenceIds: ['missing-ev'] }),
    ];
    const result = computeNeighborhood('x', concepts, relations, [], [], [], 'all');
    expect(result.usages).toHaveLength(1);
    expect(result.usages[0].missing).toBe(true);
    expect(result.usages[0].sourceTitle).toBe('来源缺失');
  });

  it('概念不存在时返回 missing 状态数据', () => {
    const result = computeNeighborhood('nope', [], [], [], [], [], 'all');
    expect(result.center).toBeNull();
    expect(result.nodes).toEqual([]);
    expect(result.edges).toEqual([]);
  });
});

describe('useNeighborhood hook', () => {
  it('从 store 读取数据并支持筛选', async () => {
    const store = await createSeedStore();
    const { result } = renderHook(() => useNeighborhood('softmax', store));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.center?.name).toBe('Softmax');
    expect(result.current.nodes).toHaveLength(6);

    act(() => {
      result.current.setFilter('applies');
    });
    expect(result.current.filter).toBe('applies');
    expect(result.current.visibleEdges.every((edge) => edge.kind === 'applies')).toBe(true);
  });

  it('监听 store 变化事件，确认新增关系后重新查询可见', async () => {
    const store = await createSeedStore();
    const { result } = renderHook(() => useNeighborhood('softmax', store));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const before = result.current.edges.length;

    await act(async () => {
      await store.putRelation(
        makeRelation({
          id: 'rel-softmax-attention-related',
          from: 'softmax',
          to: 'attention',
          kind: 'related',
          evidenceIds: ['ev-cs336-attn-softmax'],
        })
      );
    });

    await waitFor(() => expect(result.current.edges.length).toBe(before + 1));
    expect(result.current.edges.some((edge) => edge.id === 'rel-softmax-attention-related')).toBe(
      true
    );
  });

  it('证据解析：无来源证据时来源字段缺失', () => {
    const source = makeSource();
    const evidence = makeEvidence({ id: 'ev-x', sourceId: 'no-such-source' });
    const result = computeNeighborhood(
      'a',
      [makeConcept({ id: 'a' }), makeConcept({ id: 'b' })],
      [makeRelation({ id: 'r', from: 'a', to: 'b', kind: 'related', evidenceIds: ['ev-x'] })],
      [evidence],
      [source],
      [],
      'all'
    );
    expect(result.usages[0].missing).toBe(true);
    expect(result.usages[0].sourceTitle).toBe('来源缺失');
  });
});
