import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../memoryStore';
import { seedIfEmpty } from '../seedIfEmpty';
import {
  BACKUP_SCHEMA_VERSION,
  exportBackup,
  importBackup,
  parseBackup,
  stringifyBackup,
} from '../../backup';
import {
  makeConcept,
  makeEvidence,
  makePage,
  makeRelation,
  makeSeedBundle,
  makeSource,
  TEST_TIME,
} from '../../../test/fixtures';

describe('backup', () => {
  it('导出全部数据并可导入到新存储（JSON 往返）', async () => {
    const source = new MemoryStore();
    const seed = makeSeedBundle();
    await seedIfEmpty(source, seed);
    await source.putAttempt({
      id: 'att-1',
      pageId: 'test-page-1',
      blockId: 'test-block-1',
      answer: '答案',
      submittedAt: TEST_TIME,
    });

    const backup = await exportBackup(source);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.pages).toHaveLength(1);
    expect(backup.concepts).toHaveLength(2);
    expect(backup.relations).toHaveLength(1);
    expect(backup.sources).toHaveLength(1);
    expect(backup.evidences).toHaveLength(1);
    expect(backup.attempts).toHaveLength(1);
    expect(backup.session?.activePageId).toBe('test-page-1');

    const json = stringifyBackup(backup);
    const target = new MemoryStore();
    await importBackup(target, json);

    const imported = await exportBackup(target);
    expect(imported.pages).toEqual(backup.pages);
    expect(imported.concepts).toEqual(backup.concepts);
    expect(imported.relations).toEqual(backup.relations);
    expect(imported.sources).toEqual(backup.sources);
    expect(imported.evidences).toEqual(backup.evidences);
    expect(imported.attempts).toEqual(backup.attempts);
    expect(imported.session).toEqual(backup.session);
  });

  it('replace 模式先清空原有数据', async () => {
    const target = new MemoryStore();
    await target.putPage(makePage({ id: 'old-page', title: '旧页面' }));
    await target.putConcept(makeConcept({ id: 'old-concept' }));
    await target.putRelation(makeRelation({ id: 'old-rel' }));
    await target.putSource(makeSource({ id: 'old-source' }));
    await target.putEvidence(makeEvidence({ id: 'old-ev' }));

    const seed = makeSeedBundle();
    const backup = await exportBackup(await (async () => {
      const source = new MemoryStore();
      await seedIfEmpty(source, seed);
      return source;
    })());

    await importBackup(target, backup, { replace: true });
    expect(await target.getPage('old-page')).toBeUndefined();
    expect(await target.getConcept('old-concept')).toBeUndefined();
    expect(await target.getRelations()).toHaveLength(1);
    expect(await target.getSources()).toHaveLength(1);
    expect(await target.getEvidence()).toHaveLength(1);
    expect(await target.getPages()).toHaveLength(1);
  });

  it('parseBackup 校验非法输入', () => {
    expect(() => parseBackup('not json')).toThrow('备份文件不是合法的 JSON');
    expect(() => parseBackup('[]')).toThrow('备份文件格式不正确');
    expect(() => parseBackup(JSON.stringify({ schemaVersion: 99 }))).toThrow('不支持的备份版本');
    expect(() =>
      parseBackup(
        JSON.stringify({
          schemaVersion: 1,
          pages: 'bad',
          concepts: [],
          relations: [],
          sources: [],
          evidences: [],
          changeSets: [],
          attempts: [],
        })
      )
    ).toThrow('备份文件缺少 pages 列表');
    expect(() =>
      parseBackup(
        JSON.stringify({
          schemaVersion: 1,
          pages: [{ title: '缺少 id' }],
          concepts: [],
          relations: [],
          sources: [],
          evidences: [],
          changeSets: [],
          attempts: [],
        })
      )
    ).toThrow('缺少 id');
  });
});
