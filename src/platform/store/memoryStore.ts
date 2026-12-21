// 知引 Concept Orbit · 内存存储实现（测试与降级用）
// 与 IdbStore 行为保持一致；Agent E 在 feat/e-store 中补齐 IDB 适配器。

import {
  STORE_CHANGED_EVENT,
  type Attempt,
  type ChangeSet,
  type Concept,
  type Evidence,
  type Id,
  type Relation,
  type ResearchPage,
  type SessionState,
  type Source,
  type Store,
} from '../../contracts';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function notifyStoreChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(STORE_CHANGED_EVENT));
  }
}

export class MemoryStore implements Store {
  private pages = new Map<Id, ResearchPage>();
  private concepts = new Map<Id, Concept>();
  private relations = new Map<Id, Relation>();
  private sources = new Map<Id, Source>();
  private evidences = new Map<Id, Evidence>();
  private changeSets = new Map<Id, ChangeSet>();
  private attempts = new Map<Id, Attempt>();
  private session: SessionState | undefined;

  async init(): Promise<void> {
    // 内存实现无需异步初始化
  }

  async getPages(): Promise<ResearchPage[]> {
    return Array.from(this.pages.values(), clone);
  }

  async getPage(id: Id): Promise<ResearchPage | undefined> {
    const page = this.pages.get(id);
    return page ? clone(page) : undefined;
  }

  async putPage(page: ResearchPage): Promise<void> {
    this.pages.set(page.id, clone(page));
    notifyStoreChanged();
  }

  async getConcepts(): Promise<Concept[]> {
    return Array.from(this.concepts.values(), clone);
  }

  async getConcept(id: Id): Promise<Concept | undefined> {
    const concept = this.concepts.get(id);
    return concept ? clone(concept) : undefined;
  }

  async putConcept(concept: Concept): Promise<void> {
    this.concepts.set(concept.id, clone(concept));
    notifyStoreChanged();
  }

  async getRelations(): Promise<Relation[]> {
    return Array.from(this.relations.values(), clone);
  }

  async putRelation(relation: Relation): Promise<void> {
    this.relations.set(relation.id, clone(relation));
    notifyStoreChanged();
  }

  async getSources(): Promise<Source[]> {
    return Array.from(this.sources.values(), clone);
  }

  async putSource(source: Source): Promise<void> {
    this.sources.set(source.id, clone(source));
    notifyStoreChanged();
  }

  async getEvidence(): Promise<Evidence[]> {
    return Array.from(this.evidences.values(), clone);
  }

  async getEvidenceById(id: Id): Promise<Evidence | undefined> {
    const evidence = this.evidences.get(id);
    return evidence ? clone(evidence) : undefined;
  }

  async putEvidence(evidence: Evidence): Promise<void> {
    this.evidences.set(evidence.id, clone(evidence));
    notifyStoreChanged();
  }

  async getChangeSets(): Promise<ChangeSet[]> {
    return Array.from(this.changeSets.values(), clone);
  }

  async putChangeSet(cs: ChangeSet): Promise<void> {
    this.changeSets.set(cs.id, clone(cs));
    notifyStoreChanged();
  }

  async getAttempts(): Promise<Attempt[]> {
    return Array.from(this.attempts.values(), clone);
  }

  async putAttempt(attempt: Attempt): Promise<void> {
    this.attempts.set(attempt.id, clone(attempt));
    notifyStoreChanged();
  }

  async getSession(): Promise<SessionState | undefined> {
    return this.session ? clone(this.session) : undefined;
  }

  async putSession(session: SessionState): Promise<void> {
    this.session = clone(session);
    notifyStoreChanged();
  }

  async commitChangeSet(
    cs: ChangeSet,
    nextConcept: Concept,
    newEvidence: Evidence[],
    newRelations: Relation[]
  ): Promise<{ applied: boolean }> {
    const existingById = this.changeSets.get(cs.id);
    const existingByKey = Array.from(this.changeSets.values()).find(
      (item) => item.idempotencyKey === cs.idempotencyKey && item.status === 'confirmed'
    );
    if (cs.status === 'confirmed' || existingById?.status === 'confirmed' || existingByKey) {
      return { applied: false };
    }

    const existingConcept = this.concepts.get(nextConcept.id);
    const baseRevision = existingConcept?.wiki.revision ?? cs.baseRevision;
    const revision = Math.max(baseRevision + 1, nextConcept.wiki.revision);
    const confirmedAt = new Date().toISOString();

    const concept: Concept = {
      ...clone(nextConcept),
      wiki: { ...clone(nextConcept.wiki), revision },
    };
    this.concepts.set(concept.id, concept);
    for (const evidence of newEvidence) {
      this.evidences.set(evidence.id, clone(evidence));
    }
    for (const relation of newRelations) {
      this.relations.set(relation.id, clone(relation));
    }
    this.changeSets.set(cs.id, {
      ...clone(cs),
      status: 'confirmed',
      confirmedAt,
    });
    notifyStoreChanged();
    return { applied: true };
  }

  async clearAll(): Promise<void> {
    this.pages.clear();
    this.concepts.clear();
    this.relations.clear();
    this.sources.clear();
    this.evidences.clear();
    this.changeSets.clear();
    this.attempts.clear();
    this.session = undefined;
    notifyStoreChanged();
  }
}
