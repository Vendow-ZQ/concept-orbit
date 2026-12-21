import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteDB, openDB } from 'idb';
import {
  STORE_CHANGED_EVENT,
  type ChangeSet,
  type Concept,
  type Relation,
} from '../../../contracts';
import { IdbStore, DB_NAME, DB_VERSION, OBJECT_STORES, SESSION_KEY } from '../idbStore';
import { resetDemo, seedIfEmpty } from '../seedIfEmpty';
import {
  makeConcept,
  makeEvidence,
  makePage,
  makeRelation,
  makeSeedBundle,
  makeSource,
  TEST_TIME,
} from '../../../test/fixtures';

const openStores: IdbStore[] = [];

function createStore(): IdbStore {
  const store = new IdbStore();
  openStores.push(store);
  return store;
}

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

afterEach(async () => {
  await Promise.all(openStores.splice(0).map((store) => store.close()));
  await deleteDB(DB_NAME);
});

describe('IdbStore', () => {
  it('数据库名为 zhiyin，版本 1，包含全部 object stores', async () => {
    const store = createStore();
    await store.init();
    expect(DB_NAME).toBe('zhiyin');
    expect(DB_VERSION).toBe(1);

    const db = await openDB(DB_NAME);
    expect(db.version).toBe(1);
    expect(Array.from(db.objectStoreNames).sort()).toEqual([...OBJECT_STORES].sort());
    db.close();
  });

  it('CRUD：page / concept / relation / source / evidence / changeSet / attempt / session', async () => {
    const store = createStore();
    await store.init();

    const page = makePage();
    await store.putPage(page);
    expect(await store.getPage(page.id)).toEqual(page);
    expect(await store.getPages()).toEqual([page]);

    const concept = makeConcept();
    await store.putConcept(concept);
    expect(await store.getConcept(concept.id)).toEqual(concept);
    expect(await store.getConcepts()).toEqual([concept]);

    const relation = makeRelation();
    await store.putRelation(relation);
    expect(await store.getRelations()).toEqual([relation]);

    const source = makeSource();
    await store.putSource(source);
    expect(await store.getSources()).toEqual([source]);

    const evidence = makeEvidence();
    await store.putEvidence(evidence);
    expect(await store.getEvidenceById(evidence.id)).toEqual(evidence);
    expect(await store.getEvidence()).toEqual([evidence]);

    const cs = makeChangeSet();
    await store.putChangeSet(cs);
    expect(await store.getChangeSets()).toEqual([cs]);

    const attempt = {
      id: 'att-1',
      pageId: page.id,
      blockId: 'test-block-1',
      answer: '答案',
      submittedAt: TEST_TIME,
    };
    await store.putAttempt(attempt);
    expect(await store.getAttempts()).toEqual([attempt]);

    const session = {
      activePageId: page.id,
      activeConceptId: concept.id,
      selectedSourceIds: [source.id],
      savedAt: TEST_TIME,
    };
    await store.putSession(session);
    expect(await store.getSession()).toEqual(session);
    expect(await store.getPage('missing')).toBeUndefined();
    expect(await store.getConcept('missing')).toBeUndefined();
    expect(await store.getEvidenceById('missing')).toBeUndefined();
  });

  it('session 使用固定主键保存，重复写入覆盖', async () => {
    const store = createStore();
    await store.init();
    await store.putSession({ activePageId: 'p1', selectedSourceIds: [], savedAt: TEST_TIME });
    const db = await openDB(DB_NAME);
    expect(await db.get('session', SESSION_KEY)).toEqual({
      activePageId: 'p1',
      selectedSourceIds: [],
      savedAt: TEST_TIME,
    });
    db.close();

    await store.putSession({
      activePageId: 'p2',
      selectedSourceIds: ['test-source-1'],
      savedAt: TEST_TIME,
    });
    expect(await store.getSession()).toEqual({
      activePageId: 'p2',
      selectedSourceIds: ['test-source-1'],
      savedAt: TEST_TIME,
    });
  });

  it('写操作后发出 zhiyin:store-changed 事件', async () => {
    const store = createStore();
    const listener = vi.fn();
    window.addEventListener(STORE_CHANGED_EVENT, listener);
    await store.putPage(makePage());
    await store.putSession({ activePageId: 'test-page-1', selectedSourceIds: [], savedAt: TEST_TIME });
    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener(STORE_CHANGED_EVENT, listener);
  });

  it('重新打开数据库后数据仍在（模拟刷新）', async () => {
    const store = createStore();
    await store.init();
    const page = makePage({ title: '刷新后仍在' });
    const concept = makeConcept();
    const relation = makeRelation();
    const evidence = makeEvidence();
    const cs = makeChangeSet();
    await store.putPage(page);
    await store.putConcept(concept);
    await store.putRelation(relation);
    await store.putEvidence(evidence);
    await store.putChangeSet(cs);
    await store.close();
    openStores.pop();

    const reopened = createStore();
    await reopened.init();
    expect(await reopened.getPage(page.id)).toEqual(page);
    expect(await reopened.getConcept(concept.id)).toEqual(concept);
    expect(await reopened.getRelations()).toEqual([relation]);
    expect(await reopened.getEvidenceById(evidence.id)).toEqual(evidence);
    expect(await reopened.getChangeSets()).toEqual([cs]);
  });

  it('commitChangeSet 原子提交且 revision +1', async () => {
    const store = createStore();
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

  it('commitChangeSet 幂等：同 changeSet 或同 idempotencyKey 重复确认只写一次且 revision 只 +1', async () => {
    const store = createStore();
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

    const alreadyConfirmed = makeChangeSet({
      id: 'cs-3',
      idempotencyKey: 'idem-other',
      status: 'confirmed',
    });
    const fourth = await store.commitChangeSet(alreadyConfirmed, nextConcept(base), [], []);
    expect(fourth.applied).toBe(false);

    const concept = await store.getConcept(base.id);
    expect(concept?.wiki.revision).toBe(2);
    expect(await store.getEvidenceById('ev-new')).toBeDefined();
    expect((await store.getEvidence()).filter((e) => e.id === 'ev-new')).toHaveLength(1);
    expect(await store.getChangeSets()).toHaveLength(1);
  });

  it('clearAll 清空全部数据', async () => {
    const store = createStore();
    await store.putPage(makePage());
    await store.putConcept(makeConcept());
    await store.putRelation(makeRelation());
    await store.putSource(makeSource());
    await store.putEvidence(makeEvidence());
    await store.putChangeSet(makeChangeSet());
    await store.putAttempt({
      id: 'att-1',
      pageId: 'test-page-1',
      blockId: 'test-block-1',
      answer: '答案',
      submittedAt: TEST_TIME,
    });
    await store.putSession({
      activePageId: 'test-page-1',
      selectedSourceIds: [],
      savedAt: TEST_TIME,
    });
    await store.clearAll();
    expect(await store.getPages()).toEqual([]);
    expect(await store.getConcepts()).toEqual([]);
    expect(await store.getRelations()).toEqual([]);
    expect(await store.getSources()).toEqual([]);
    expect(await store.getEvidence()).toEqual([]);
    expect(await store.getChangeSets()).toEqual([]);
    expect(await store.getAttempts()).toEqual([]);
    expect(await store.getSession()).toBeUndefined();
  });
});

describe('IdbStore + seedIfEmpty', () => {
  it('空库写入种子并建立会话，重复 init/seed 不重复写、不覆盖用户数据', async () => {
    const store = createStore();
    const seed = makeSeedBundle();

    expect(await seedIfEmpty(store, seed)).toBe(true);
    expect(await store.getPages()).toHaveLength(1);
    expect(await store.getConcepts()).toHaveLength(2);
    expect(await store.getRelations()).toHaveLength(1);
    expect(await store.getSources()).toHaveLength(1);
    expect(await store.getEvidence()).toHaveLength(1);
    expect((await store.getSession())?.activePageId).toBe('test-page-1');

    await store.init();
    expect(await seedIfEmpty(store, seed)).toBe(false);
    expect(await store.getPages()).toHaveLength(1);

    const modified = makePage({ title: '用户改过的标题' });
    await store.putPage(modified);
    expect(await seedIfEmpty(store, seed)).toBe(false);
    expect((await store.getPage('test-page-1'))?.title).toBe('用户改过的标题');
    expect(await store.getConcepts()).toHaveLength(2);
  });

  it('resetDemo 清空后重新写入种子', async () => {
    const store = createStore();
    const seed = makeSeedBundle();
    await seedIfEmpty(store, seed);
    await store.putPage(makePage({ id: 'extra-page', title: '额外页面' }));
    await resetDemo(store, seed);
    expect(await store.getPages()).toHaveLength(1);
    expect((await store.getPages())[0].id).toBe('test-page-1');
    expect((await store.getSession())?.activePageId).toBe('test-page-1');
  });
});
