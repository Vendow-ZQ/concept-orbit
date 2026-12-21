// 图谱单测夹具：用 MemoryStore + 种子数据或自定义小图。

import type { Concept, Relation, Store } from '../../../contracts';
import { MemoryStore } from '../../../platform/store/memoryStore';
import { seedIfEmpty } from '../../../platform/store/seedIfEmpty';
import { seedBundle } from '../../../seed';
import { makeConcept, makeRelation } from '../../../test/fixtures';

export async function createSeedStore(): Promise<MemoryStore> {
  const store = new MemoryStore();
  await seedIfEmpty(store, seedBundle);
  return store;
}

export interface SmallGraphFixture {
  store: Store;
  concepts: Concept[];
  relations: Relation[];
}

/**
 * 小图：
 *   a（中心）→ b  prereq
 *   c → a         applies
 *   a ↔ d         related
 *   b ↔ d         related（邻居之间的边）
 *   e → f         prereq（与中心无关）
 *   另有一条重复的 a → b prereq（不同 id，证据合并）
 */
export async function createSmallGraphStore(): Promise<SmallGraphFixture> {
  const store = new MemoryStore();
  const concepts = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) =>
    makeConcept({ id, name: `概念${id.toUpperCase()}` })
  );
  const relations: Relation[] = [
    makeRelation({ id: 'r1', from: 'a', to: 'b', kind: 'prereq', evidenceIds: ['ev-1'] }),
    makeRelation({ id: 'r2', from: 'c', to: 'a', kind: 'applies', evidenceIds: ['ev-2'] }),
    makeRelation({ id: 'r3', from: 'a', to: 'd', kind: 'related', evidenceIds: [] }),
    makeRelation({ id: 'r4', from: 'b', to: 'd', kind: 'related', evidenceIds: [] }),
    makeRelation({ id: 'r5', from: 'e', to: 'f', kind: 'prereq', evidenceIds: [] }),
    makeRelation({
      id: 'r1-dup',
      from: 'a',
      to: 'b',
      kind: 'prereq',
      evidenceIds: ['ev-1', 'ev-3'],
      manualReason: '重复确认合并',
    }),
  ];
  for (const concept of concepts) await store.putConcept(concept);
  for (const relation of relations) await store.putRelation(relation);
  return { store, concepts, relations };
}
