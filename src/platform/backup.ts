// 知引 Concept Orbit · JSON 备份（P1：导出/导入全部数据）
// 仅通过 Store 接口读写，不直接接触 IndexedDB。

import type {
  Attempt,
  ChangeSet,
  Concept,
  Evidence,
  Relation,
  ResearchPage,
  SessionState,
  Source,
  Store,
} from '../contracts';

export const BACKUP_SCHEMA_VERSION = 1;

export interface StoreBackup {
  schemaVersion: number;
  exportedAt: string;
  pages: ResearchPage[];
  concepts: Concept[];
  relations: Relation[];
  sources: Source[];
  evidences: Evidence[];
  changeSets: ChangeSet[];
  attempts: Attempt[];
  session?: SessionState;
}

export interface ImportBackupOptions {
  /** true：先 clearAll 再写入（替换）；false/缺省：按主键合并写入 */
  replace?: boolean;
}

export async function exportBackup(store: Store): Promise<StoreBackup> {
  await store.init();
  const [pages, concepts, relations, sources, evidences, changeSets, attempts, session] =
    await Promise.all([
      store.getPages(),
      store.getConcepts(),
      store.getRelations(),
      store.getSources(),
      store.getEvidence(),
      store.getChangeSets(),
      store.getAttempts(),
      store.getSession(),
    ]);
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    pages,
    concepts,
    relations,
    sources,
    evidences,
    changeSets,
    attempts,
    session,
  };
}

export function stringifyBackup(backup: StoreBackup): string {
  return JSON.stringify(backup, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseBackup(json: string): StoreBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('备份文件不是合法的 JSON');
  }
  if (!isRecord(raw)) {
    throw new Error('备份文件格式不正确');
  }
  if (raw.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`不支持的备份版本：${String(raw.schemaVersion ?? '未知')}`);
  }
  const listKeys = [
    'pages',
    'concepts',
    'relations',
    'sources',
    'evidences',
    'changeSets',
    'attempts',
  ] as const;
  for (const key of listKeys) {
    if (!Array.isArray(raw[key])) {
      throw new Error(`备份文件缺少 ${key} 列表`);
    }
  }
  const idKeys = [
    'pages',
    'concepts',
    'relations',
    'sources',
    'evidences',
    'changeSets',
    'attempts',
  ] as const;
  for (const key of idKeys) {
    const items = raw[key] as unknown[];
    if (!items.every((item) => isRecord(item) && typeof item.id === 'string')) {
      throw new Error(`备份文件 ${key} 中存在缺少 id 的记录`);
    }
  }
  if (raw.session !== undefined && !isRecord(raw.session)) {
    throw new Error('备份文件 session 字段格式不正确');
  }
  return raw as unknown as StoreBackup;
}

export async function importBackup(
  store: Store,
  backup: StoreBackup | string,
  options: ImportBackupOptions = {}
): Promise<void> {
  const data = typeof backup === 'string' ? parseBackup(backup) : backup;
  await store.init();
  if (options.replace) {
    await store.clearAll();
  }
  for (const source of data.sources) {
    await store.putSource(source);
  }
  for (const evidence of data.evidences) {
    await store.putEvidence(evidence);
  }
  for (const concept of data.concepts) {
    await store.putConcept(concept);
  }
  for (const relation of data.relations) {
    await store.putRelation(relation);
  }
  for (const page of data.pages) {
    await store.putPage(page);
  }
  for (const cs of data.changeSets) {
    await store.putChangeSet(cs);
  }
  for (const attempt of data.attempts) {
    await store.putAttempt(attempt);
  }
  if (data.session) {
    await store.putSession(data.session);
  }
}
