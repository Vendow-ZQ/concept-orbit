// 知引 Concept Orbit · 存储接口（TECH.md §3.3）
// MemoryStore 与 IdbStore 实现同一接口；所有写操作成功后发出 STORE_CHANGED_EVENT。

import type {
  Attempt,
  ChangeSet,
  Concept,
  Evidence,
  Id,
  Relation,
  ResearchPage,
  SessionState,
  Source,
} from './types';

export const STORE_CHANGED_EVENT = 'zhiyin:store-changed';

export interface Store {
  init(): Promise<void>;

  getPages(): Promise<ResearchPage[]>;
  getPage(id: Id): Promise<ResearchPage | undefined>;
  putPage(page: ResearchPage): Promise<void>;

  getConcepts(): Promise<Concept[]>;
  getConcept(id: Id): Promise<Concept | undefined>;
  putConcept(concept: Concept): Promise<void>;

  getRelations(): Promise<Relation[]>;
  putRelation(relation: Relation): Promise<void>; // 幂等去重由 domain 层负责

  getSources(): Promise<Source[]>;
  putSource(source: Source): Promise<void>;

  getEvidence(): Promise<Evidence[]>;
  getEvidenceById(id: Id): Promise<Evidence | undefined>;
  putEvidence(e: Evidence): Promise<void>;

  getChangeSets(): Promise<ChangeSet[]>;
  putChangeSet(cs: ChangeSet): Promise<void>;

  getAttempts(): Promise<Attempt[]>;
  putAttempt(a: Attempt): Promise<void>;

  getSession(): Promise<SessionState | undefined>;
  putSession(s: SessionState): Promise<void>;

  // 原子确认：若 cs.status === 'confirmed' 直接返回 {applied:false}；
  // 否则在同一事务内写 concept(revision+1)、evidence、relations、changeSet=confirmed
  commitChangeSet(
    cs: ChangeSet,
    nextConcept: Concept,
    newEvidence: Evidence[],
    newRelations: Relation[]
  ): Promise<{ applied: boolean }>;

  clearAll(): Promise<void>; // 仅调试/测试/重置演示用
}
