import { describe, expect, it, vi } from 'vitest';
import {
  STORE_CHANGED_EVENT,
  type ChangeSet,
  type Concept,
  type Relation,
} from '../contracts';
import { MemoryStore } from '../platform/store/memoryStore';
import { resetDemo, seedIfEmpty } from '../platform/store/seedIfEmpty';
import {
  makeConcept,
  makeEvidence,
  makePage,
  makeRelation,
  makeSeedBundle,
  makeSource,
  TEST_TIME,
} from './fixtures';

function makeChangeSet(overrides: Partial<ChangeSet> = {}): ChangeSet {
  return {
    id: 'cs-1',
    conceptId: 'test-concept-1',
    requestId: 'req-1',
    baseRevision: 1,
    patch: { addSections: [{ heading: '新章节', body: '新内容' }] },
    newEvidence: [makeEvidence({ id: 'ev-new' })],
    newRelations: [
      { from: 'test-concept-1', to: 'test-concept-2', kind: 'related', evidenceIds: ['ev-new'] },
    ],
    status: 'pending',
    idempotencyKey: 'idem-1',
    createdAt: TEST_TIME,
    ...overrides,
  };
}

function nextConcept(concept: Concept, revision = 1): Concept {
  return {
    ...concept,
    wiki: {
      ...concept.wiki,
      revision,
      sections: [...concept.wiki.sections, { heading: '新章节', body: '新内容' }],
    },
  };
}

function newRelation(id = 'rel-new'): Relation {
  return makeRelation({ id, from: 'test-concept-1', to: 'test-concept-2', evidenceIds: ['ev-new'] });
}

describe('MemoryStore', () => {
  it('CRUD：page / concept / relation / source / evidence / session', async () => {
    const store = new MemoryStore();
    await store.init();

    const page = makePage();
    await store.putPage(page);
    expect(await store.getPage(page.id)).toEqual(page);
    expect(await store.getPages()).toHaveLength(1);

    const concept = makeConcept();
    await store.putConcept(concept);
    expect(await store.getConcept(concept.id)).toEqual(concept);

    const relation = makeRelation();
    await store.putRelation(relation);
    expect(await store.getRelations()).toHaveLength(1);

    const source = makeSource();
    await store.putSource(source);
    expect(await store.getSources()).toHaveLength(1);

    const evidence = makeEvidence();
    await store.putEvidence(evidence);
    expect(await store.getEvidenceById(evidence.id)).toEqual(evidence);

    const session = {
      activePageId: page.id,
      selectedSourceIds: [source.id],
      savedAt: TEST_TIME,
    };
    await store.putSession(session);
    expect(await store.getSession()).toEqual(session);
  });

  it('写操作后发出 zhiyin:store-changed 事件', async () => {
    const store = new MemoryStore();
    const listener = vi.fn();
    window.addEventListener(STORE_CHANGED_EVENT, listener);
    await store.putPage(makePage());
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(STORE_CHANGED_EVENT, listener);
  });

  it('commitChangeSet 原子提交且 revision +1', async () => {
    const store = new MemoryStore();
    const base = makeConcept();
    await store.putConcept(base);

    const cs = makeChangeSet();
    const result = await store.commitChangeSet(cs, nextConcept(base), cs.newEvidence, [
      newRelation(),
    ]);
    expect(result).toEqual({ applied: true });

    const concept = await store.getConcept(base.id);
    expect(concept?.wiki.revision).toBe(2);
    expect(concept?.wiki.sections).toHaveLength(2);
    expect(await store.getEvidenceById('ev-new')).toBeDefined();
    expect(await store.getRelations()).toHaveLength(1);
    const stored = (await store.getChangeSets()).find((item) => item.id === cs.id);
    expect(stored?.status).toBe('confirmed');
    expect(stored?.confirmedAt).toBeTruthy();
  });

  it('commitChangeSet 幂等：同 changeSet 或同 idempotencyKey 重复确认只写一次', async () => {
    const store = new MemoryStore();
    const base = makeConcept();
    await store.putConcept(base);
    const cs = makeChangeSet();

    const first = await store.commitChangeSet(cs, nextConcept(base), cs.newEvidence, []);
    expect(first.applied).toBe(true);

    const second = await store.commitChangeSet(cs, nextConcept(base), cs.newEvidence, []);
    expect(second.applied).toBe(false);

    const duplicate = makeChangeSet({ id: 'cs-2' });
    const third = await store.commitChangeSet(duplicate, nextConcept(base), duplicate.newEvidence, []);
    expect(third.applied).toBe(false);

    const concept = await store.getConcept(base.id);
    expect(concept?.wiki.revision).toBe(2);
    expect(await store.getEvidenceById('ev-new')).toBeDefined();
    expect((await store.getEvidence()).filter((e) => e.id === 'ev-new')).toHaveLength(1);
  });

  it('clearAll 清空全部数据', async () => {
    const store = new MemoryStore();
    await store.putPage(makePage());
    await store.putConcept(makeConcept());
    await store.putSession({
      activePageId: 'test-page-1',
      selectedSourceIds: [],
      savedAt: TEST_TIME,
    });
    await store.clearAll();
    expect(await store.getPages()).toEqual([]);
    expect(await store.getConcepts()).toEqual([]);
    expect(await store.getSession()).toBeUndefined();
  });
});

describe('seedIfEmpty', () => {
  it('空库写入种子并建立会话，重复调用不覆盖', async () => {
    const store = new MemoryStore();
    const seed = makeSeedBundle();

    expect(await seedIfEmpty(store, seed)).toBe(true);
    expect(await store.getPages()).toHaveLength(1);
    expect(await store.getConcepts()).toHaveLength(2);
    expect(await store.getRelations()).toHaveLength(1);
    expect((await store.getSession())?.activePageId).toBe('test-page-1');

    const modified = makePage({ title: '用户改过的标题' });
    await store.putPage(modified);
    expect(await seedIfEmpty(store, seed)).toBe(false);
    expect((await store.getPage('test-page-1'))?.title).toBe('用户改过的标题');
  });

  it('resetDemo 清空后重新写入种子', async () => {
    const store = new MemoryStore();
    const seed = makeSeedBundle();
    await seedIfEmpty(store, seed);
    await store.putPage(makePage({ id: 'extra-page', title: '额外页面' }));
    await resetDemo(store, seed);
    expect(await store.getPages()).toHaveLength(1);
    expect((await store.getPages())[0].id).toBe('test-page-1');
  });
});
