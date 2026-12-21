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

/** 仅调试/测试/重置演示用 */
export async function resetDemo(store: Store, seed: SeedBundle): Promise<void> {
  await store.clearAll();
  await seedIfEmpty(store, seed);
}
