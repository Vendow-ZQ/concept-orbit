import { beforeEach, describe, expect, it } from 'vitest';
import type { ChangeSet, Concept, Evidence, PendingRelation, Relation } from '../../../contracts';
import { MemoryStore } from '../../../platform/store/memoryStore';
import { seedIfEmpty } from '../../../platform/store/seedIfEmpty';
import { seedBundle } from '../../../seed';
import {
  applyWikiPatch,
  buildRelations,
  confirmChangeSet,
  createChangeSet,
  discardChangeSet,
  makeIdempotencyKey,
} from '../changeset';

const QUOTE =
  '当 Temperature 较低时，原本具有较高 Logit 的 Token 会获得更大的相对优势，分布更加尖锐。';

function makeTopPConcept(): Concept {
  return {
    id: 'top-p-sampling',
    name: 'Top-p 采样',
    aliases: ['核采样'],
    wiki: {
      summary: '',
      sections: [],
      revision: 0,
      updatedAt: '2026-12-21T00:00:00.000Z',
      updatedBy: 'user',
    },
  };
}

function makeImportChangeSet(overrides: Partial<ChangeSet> = {}): ChangeSet {
  const evidence: Evidence = {
    id: 'ev-import-test-1',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-temperature',
    quote: QUOTE,
  };
  const relation: PendingRelation = {
    from: 'temperature-sampling',
    to: 'top-p-sampling',
    kind: 'related',
    evidenceIds: [evidence.id],
    manualReason: '导入摘录指出温度采样常与 Top-p 采样一起使用。',
  };
  return createChangeSet({
    conceptId: 'temperature-sampling',
    baseRevision: 1,
    patch: {
      addSections: [{ heading: '导入补充：温度采样', body: '温度采样常与 Top-p 采样一起使用。' }],
    },
    newEvidence: [evidence],
    newRelations: [relation],
    ...overrides,
  });
}

describe('ChangeSet 幂等确认', () => {
  let store: MemoryStore;

  beforeEach(async () => {
    store = new MemoryStore();
    await seedIfEmpty(store, seedBundle);
    await store.putConcept(makeTopPConcept());
  });

  it('连续两次 confirm：第二次 applied=false 且 revision 只 +1', async () => {
    const before = await store.getConcept('temperature-sampling');
    expect(before?.wiki.revision).toBe(1);
    const cs = makeImportChangeSet();

    const first = await confirmChangeSet(store, cs);
    expect(first.applied).toBe(true);
    expect(first.changeSet.status).toBe('confirmed');

    const afterFirst = await store.getConcept('temperature-sampling');
    expect(afterFirst?.wiki.revision).toBe(2);
    expect(afterFirst?.wiki.sections.some((s) => s.heading === '导入补充：温度采样')).toBe(true);
    expect(afterFirst?.wiki.updatedBy).toBe('user');

    const evidence = await store.getEvidenceById('ev-import-test-1');
    expect(evidence?.quote).toBe(QUOTE);

    const relationsAfterFirst = await store.getRelations();
    const newRelations = relationsAfterFirst.filter(
      (relation) =>
        relation.kind === 'related' &&
        ((relation.from === 'temperature-sampling' && relation.to === 'top-p-sampling') ||
          (relation.from === 'top-p-sampling' && relation.to === 'temperature-sampling'))
    );
    expect(newRelations).toHaveLength(1);
    expect(newRelations[0].evidenceIds).toEqual(['ev-import-test-1']);

    const second = await confirmChangeSet(store, cs);
    expect(second.applied).toBe(false);

    const afterSecond = await store.getConcept('temperature-sampling');
    expect(afterSecond?.wiki.revision).toBe(2);
    expect((await store.getEvidence()).filter((e) => e.id === 'ev-import-test-1')).toHaveLength(1);
    const relationsAfterSecond = await store.getRelations();
    expect(relationsAfterSecond).toHaveLength(relationsAfterFirst.length);
    const changeSets = await store.getChangeSets();
    expect(changeSets.filter((item) => item.id === cs.id)).toHaveLength(1);
    expect(changeSets.find((item) => item.id === cs.id)?.status).toBe('confirmed');
  });

  it('相同 idempotencyKey 的不同 id 重复确认也不会重复写入', async () => {
    const cs = makeImportChangeSet();
    const clone: ChangeSet = { ...cs, id: `${cs.id}-copy` };
    expect(clone.idempotencyKey).toBe(cs.idempotencyKey);

    const first = await confirmChangeSet(store, cs);
    expect(first.applied).toBe(true);
    const second = await confirmChangeSet(store, clone);
    expect(second.applied).toBe(false);
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(2);
  });

  it('同一内容生成相同 idempotencyKey 与 id', () => {
    const a = makeImportChangeSet();
    const b = makeImportChangeSet();
    expect(a.idempotencyKey).toBe(b.idempotencyKey);
    expect(a.id).toBe(b.id);
    const key = makeIdempotencyKey({
      conceptId: a.conceptId,
      patch: a.patch,
      newEvidence: a.newEvidence,
      newRelations: a.newRelations,
    });
    expect(key).toBe(a.idempotencyKey);
  });

  it('引文无法在原文定位时拒绝写入并保留 pending 供重试', async () => {
    const bad = makeImportChangeSet({
      newEvidence: [
        {
          id: 'ev-bad',
          sourceId: 'cs329z-l02',
          segmentId: 'cs329z-l02-temperature',
          quote: '这句并不存在于原文片段中',
        },
      ],
    });
    await store.putChangeSet(bad);
    await expect(confirmChangeSet(store, bad)).rejects.toThrow(/无法在原文片段中定位/);
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);
    const persisted = (await store.getChangeSets()).find((item) => item.id === bad.id);
    expect(persisted?.status).toBe('pending');
  });

  it('store 写入失败后保留预览可重试', async () => {
    class FlakyStore extends MemoryStore {
      failOnce = true;
      override async commitChangeSet(
        cs: ChangeSet,
        nextConcept: Concept,
        newEvidence: Evidence[],
        newRelations: Relation[]
      ): Promise<{ applied: boolean }> {
        if (this.failOnce) {
          this.failOnce = false;
          throw new Error('模拟写入失败');
        }
        return super.commitChangeSet(cs, nextConcept, newEvidence, newRelations);
      }
    }
    const flaky = new FlakyStore();
    await seedIfEmpty(flaky, seedBundle);
    await flaky.putConcept(makeTopPConcept());
    const cs = makeImportChangeSet();
    await flaky.putChangeSet(cs);

    await expect(confirmChangeSet(flaky, cs)).rejects.toThrow('模拟写入失败');
    expect((await flaky.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);
    expect((await flaky.getChangeSets()).find((item) => item.id === cs.id)?.status).toBe('pending');

    const retry = await confirmChangeSet(flaky, cs);
    expect(retry.applied).toBe(true);
    expect((await flaky.getConcept('temperature-sampling'))?.wiki.revision).toBe(2);
  });

  it('discardChangeSet 标记 discarded 且不改 Wiki', async () => {
    const cs = makeImportChangeSet();
    await store.putChangeSet(cs);
    const discarded = await discardChangeSet(store, cs);
    expect(discarded.status).toBe('discarded');
    expect((await store.getConcept('temperature-sampling'))?.wiki.revision).toBe(1);
  });
});

describe('关系去重', () => {
  it('与已有关系同类别同端点时复用 id 并合并证据', async () => {
    const store = new MemoryStore();
    await seedIfEmpty(store, seedBundle);
    const existing = (await store.getRelations()).find(
      (relation) => relation.id === 'rel-softmax-applies-temperature-sampling'
    );
    expect(existing).toBeDefined();

    const pending: PendingRelation = {
      from: 'softmax',
      to: 'temperature-sampling',
      kind: 'applies',
      evidenceIds: ['ev-import-merge'],
    };
    const writes = buildRelations(await store.getRelations(), [pending]);
    expect(writes).toHaveLength(1);
    expect(writes[0].id).toBe('rel-softmax-applies-temperature-sampling');
    expect(writes[0].evidenceIds).toContain('ev-import-merge');
    expect(writes[0].evidenceIds).toContain('ev-cs329z-temperature-formula');

    const cs = createChangeSet({
      conceptId: 'temperature-sampling',
      baseRevision: 1,
      patch: { addAliases: ['温度采样补充'] },
      newEvidence: [
        {
          id: 'ev-import-merge',
          sourceId: 'cs329z-l02',
          segmentId: 'cs329z-l02-temperature',
          quote: QUOTE,
        },
      ],
      newRelations: [pending],
    });
    const result = await confirmChangeSet(store, cs);
    expect(result.applied).toBe(true);
    const relations = await store.getRelations();
    const same = relations.filter(
      (relation) =>
        relation.kind === 'applies' &&
        relation.from === 'softmax' &&
        relation.to === 'temperature-sampling'
    );
    expect(same).toHaveLength(1);
    expect(same[0].evidenceIds).toContain('ev-import-merge');
  });

  it('重复 pending（含 related 反向）只生成一条关系', () => {
    const pending: PendingRelation[] = [
      {
        from: 'temperature-sampling',
        to: 'top-p-sampling',
        kind: 'related',
        evidenceIds: ['ev-1'],
      },
      {
        from: 'top-p-sampling',
        to: 'temperature-sampling',
        kind: 'related',
        evidenceIds: ['ev-1', 'ev-2'],
      },
    ];
    const writes = buildRelations([], pending);
    expect(writes).toHaveLength(1);
    expect(writes[0].evidenceIds).toEqual(['ev-1', 'ev-2']);
  });
});

describe('applyWikiPatch', () => {
  it('覆盖 summary、按 heading 替换/追加 section、别名去重并 revision +1', () => {
    const concept: Concept = {
      id: 'demo',
      name: 'Demo',
      aliases: ['示例'],
      wiki: {
        summary: '旧摘要',
        sections: [{ heading: '定义', body: '旧定义' }],
        revision: 3,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedBy: 'seed',
      },
    };
    const next = applyWikiPatch(
      concept,
      {
        summary: '新摘要',
        replaceSections: [{ heading: '定义', body: '新定义' }],
        addSections: [{ heading: '补充', body: '新增段落' }],
        addAliases: ['示例', 'DEMO'],
      },
      { updatedBy: 'user', now: '2026-12-21T10:00:00.000Z' }
    );
    expect(next.wiki.summary).toBe('新摘要');
    expect(next.wiki.sections).toEqual([
      { heading: '定义', body: '新定义' },
      { heading: '补充', body: '新增段落' },
    ]);
    expect(next.aliases).toEqual(['示例', 'DEMO']);
    expect(next.wiki.revision).toBe(4);
    expect(next.wiki.updatedBy).toBe('user');
  });
});
