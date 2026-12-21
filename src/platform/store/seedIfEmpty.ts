// 知引 Concept Orbit · 种子初始化骨架
// 库为空（无 pages 且无 concepts）时写入 SeedBundle 并建立会话；非空时不覆盖用户数据。
// Agent E 将在 feat/e-store 中补齐 IdbStore、StoreProvider 与完整单测。

import type { SeedBundle, Store } from '../../contracts';

export async function seedIfEmpty(store: Store, seed: SeedBundle): Promise<boolean> {
  await store.init();
  const [pages, concepts] = await Promise.all([store.getPages(), store.getConcepts()]);
  if (pages.length > 0 || concepts.length > 0) return false;

  for (const source of seed.sources) {
    await store.putSource(source);
  }
  for (const evidence of seed.evidences) {
    await store.putEvidence(evidence);
  }
  for (const concept of seed.concepts) {
    await store.putConcept(concept);
  }
  for (const relation of seed.relations) {
    await store.putRelation(relation);
  }
  for (const page of seed.pages) {
    await store.putPage(page);
  }
  await store.putSession(seed.session);
  return true;
}

/**
 * 非破坏式增量同步种子：
 * - 缺失的 source / evidence / concept / relation 补入；
 * - 仍由种子维护且未编辑（updatedBy=seed、revision=1）的旧概念升级为最新富内容；
 * - 用户已编辑或导入确认过的概念不覆盖。
 */
export async function syncSeed(store: Store, seed: SeedBundle): Promise<void> {
  await store.init();
  const [sources, evidences, concepts, relations] = await Promise.all([
    store.getSources(),
    store.getEvidence(),
    store.getConcepts(),
    store.getRelations(),
  ]);
  const sourceIds = new Set(sources.map((item) => item.id));
  const evidenceIds = new Set(evidences.map((item) => item.id));
  const conceptById = new Map(concepts.map((item) => [item.id, item]));
  const relationIds = new Set(relations.map((item) => item.id));

  for (const source of seed.sources) {
    if (!sourceIds.has(source.id)) await store.putSource(source);
  }
  for (const evidence of seed.evidences) {
    if (!evidenceIds.has(evidence.id)) await store.putEvidence(evidence);
  }
  for (const concept of seed.concepts) {
    const existing = conceptById.get(concept.id);
    if (!existing) {
      await store.putConcept(concept);
    } else if (
      existing.wiki.updatedBy === 'seed' &&
      existing.wiki.revision === 1 &&
      (!existing.wiki.resources || existing.wiki.resources.length === 0)
    ) {
      // 旧版种子词条升级为富内容；已升级或用户编辑过的词条不覆盖
      await store.putConcept(concept);
    }
  }
  for (const relation of seed.relations) {
    if (!relationIds.has(relation.id)) await store.putRelation(relation);
  }
}

/** 仅调试/测试/重置演示用 */
export async function resetDemo(store: Store, seed: SeedBundle): Promise<void> {
  await store.clearAll();
  await seedIfEmpty(store, seed);
}
