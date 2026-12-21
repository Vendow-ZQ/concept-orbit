// 知引 Concept Orbit · IndexedDB 存储适配器（TECH.md §3.3）
// 数据库名 zhiyin，版本 1；与 MemoryStore 行为一致；所有写操作成功后发出 STORE_CHANGED_EVENT。

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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

export const DB_NAME = 'zhiyin';
export const DB_VERSION = 1;
export const SESSION_KEY = 'current';

export const OBJECT_STORES = [
  'pages',
  'concepts',
  'relations',
  'sources',
  'evidences',
  'changeSets',
  'attempts',
  'session',
] as const;

interface ZhiyinDB extends DBSchema {
  pages: { key: Id; value: ResearchPage };
  concepts: { key: Id; value: Concept };
  relations: { key: Id; value: Relation };
  sources: { key: Id; value: Source };
  evidences: { key: Id; value: Evidence };
  changeSets: { key: Id; value: ChangeSet };
  attempts: { key: Id; value: Attempt };
  session: { key: string; value: SessionState };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function notifyStoreChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(STORE_CHANGED_EVENT));
  }
}

export class IdbStore implements Store {
  private dbPromise: Promise<IDBPDatabase<ZhiyinDB>> | null = null;

  constructor(private readonly dbName: string = DB_NAME) {}

  private getDb(): Promise<IDBPDatabase<ZhiyinDB>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<ZhiyinDB>(this.dbName, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('pages')) {
            db.createObjectStore('pages', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('concepts')) {
            db.createObjectStore('concepts', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('relations')) {
            db.createObjectStore('relations', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('sources')) {
            db.createObjectStore('sources', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('evidences')) {
            db.createObjectStore('evidences', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('changeSets')) {
            db.createObjectStore('changeSets', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('attempts')) {
            db.createObjectStore('attempts', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('session')) {
            // SessionState 无 id 字段，使用固定外部主键 SESSION_KEY
            db.createObjectStore('session');
          }
        },
        blocking: () => {
          // 其他标签页升级数据库时主动关闭当前连接，避免阻塞
          void this.close();
        },
      }).catch((error: unknown) => {
        this.dbPromise = null;
        throw error;
      });
    }
    return this.dbPromise;
  }

  async init(): Promise<void> {
    await this.getDb();
  }

  /** 关闭数据库连接（测试或需要释放连接时使用） */
  async close(): Promise<void> {
    if (!this.dbPromise) return;
    try {
      const db = await this.dbPromise;
      db.close();
    } catch {
      // 连接已失败，无需关闭
    }
    this.dbPromise = null;
  }

  async getPages(): Promise<ResearchPage[]> {
    const db = await this.getDb();
    return db.getAll('pages');
  }

  async getPage(id: Id): Promise<ResearchPage | undefined> {
    const db = await this.getDb();
    return db.get('pages', id);
  }

  async putPage(page: ResearchPage): Promise<void> {
    const db = await this.getDb();
    await db.put('pages', clone(page));
    notifyStoreChanged();
  }

  async getConcepts(): Promise<Concept[]> {
    const db = await this.getDb();
    return db.getAll('concepts');
  }

  async getConcept(id: Id): Promise<Concept | undefined> {
    const db = await this.getDb();
    return db.get('concepts', id);
  }

  async putConcept(concept: Concept): Promise<void> {
    const db = await this.getDb();
    await db.put('concepts', clone(concept));
    notifyStoreChanged();
  }

  async getRelations(): Promise<Relation[]> {
    const db = await this.getDb();
    return db.getAll('relations');
  }

  async putRelation(relation: Relation): Promise<void> {
    const db = await this.getDb();
    await db.put('relations', clone(relation));
    notifyStoreChanged();
  }

  async getSources(): Promise<Source[]> {
    const db = await this.getDb();
    return db.getAll('sources');
  }

  async putSource(source: Source): Promise<void> {
    const db = await this.getDb();
    await db.put('sources', clone(source));
    notifyStoreChanged();
  }

  async getEvidence(): Promise<Evidence[]> {
    const db = await this.getDb();
    return db.getAll('evidences');
  }

  async getEvidenceById(id: Id): Promise<Evidence | undefined> {
    const db = await this.getDb();
    return db.get('evidences', id);
  }

  async putEvidence(evidence: Evidence): Promise<void> {
    const db = await this.getDb();
    await db.put('evidences', clone(evidence));
    notifyStoreChanged();
  }

  async getChangeSets(): Promise<ChangeSet[]> {
    const db = await this.getDb();
    return db.getAll('changeSets');
  }

  async putChangeSet(cs: ChangeSet): Promise<void> {
    const db = await this.getDb();
    await db.put('changeSets', clone(cs));
    notifyStoreChanged();
  }

  async getAttempts(): Promise<Attempt[]> {
    const db = await this.getDb();
    return db.getAll('attempts');
  }

  async putAttempt(attempt: Attempt): Promise<void> {
    const db = await this.getDb();
    await db.put('attempts', clone(attempt));
    notifyStoreChanged();
  }

  async getSession(): Promise<SessionState | undefined> {
    const db = await this.getDb();
    return db.get('session', SESSION_KEY);
  }

  async putSession(session: SessionState): Promise<void> {
    const db = await this.getDb();
    await db.put('session', clone(session), SESSION_KEY);
    notifyStoreChanged();
  }

  async commitChangeSet(
    cs: ChangeSet,
    nextConcept: Concept,
    newEvidence: Evidence[],
    newRelations: Relation[]
  ): Promise<{ applied: boolean }> {
    const db = await this.getDb();
    const tx = db.transaction(['changeSets', 'concepts', 'evidences', 'relations'], 'readwrite');
    const changeSetStore = tx.objectStore('changeSets');

    const existingById = await changeSetStore.get(cs.id);
    if (cs.status === 'confirmed' || existingById?.status === 'confirmed') {
      await tx.done;
      return { applied: false };
    }

    const allChangeSets = await changeSetStore.getAll();
    const existingByKey = allChangeSets.some(
      (item) => item.idempotencyKey === cs.idempotencyKey && item.status === 'confirmed'
    );
    if (existingByKey) {
      await tx.done;
      return { applied: false };
    }

    const conceptStore = tx.objectStore('concepts');
    const existingConcept = await conceptStore.get(nextConcept.id);
    const baseRevision = existingConcept?.wiki.revision ?? cs.baseRevision;
    const revision = Math.max(baseRevision + 1, nextConcept.wiki.revision);
    const confirmedAt = new Date().toISOString();

    const concept: Concept = {
      ...clone(nextConcept),
      wiki: { ...clone(nextConcept.wiki), revision },
    };
    await conceptStore.put(concept);

    const evidenceStore = tx.objectStore('evidences');
    for (const evidence of newEvidence) {
      await evidenceStore.put(clone(evidence));
    }

    const relationStore = tx.objectStore('relations');
    for (const relation of newRelations) {
      await relationStore.put(clone(relation));
    }

    await changeSetStore.put({
      ...clone(cs),
      status: 'confirmed',
      confirmedAt,
    });

    await tx.done;
    notifyStoreChanged();
    return { applied: true };
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(
      [
        'pages',
        'concepts',
        'relations',
        'sources',
        'evidences',
        'changeSets',
        'attempts',
        'session',
      ],
      'readwrite'
    );
    await Promise.all([
      tx.objectStore('pages').clear(),
      tx.objectStore('concepts').clear(),
      tx.objectStore('relations').clear(),
      tx.objectStore('sources').clear(),
      tx.objectStore('evidences').clear(),
      tx.objectStore('changeSets').clear(),
      tx.objectStore('attempts').clear(),
      tx.objectStore('session').clear(),
    ]);
    await tx.done;
    notifyStoreChanged();
  }
}
