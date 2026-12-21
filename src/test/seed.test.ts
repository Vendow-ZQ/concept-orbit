import { describe, expect, it } from 'vitest';
import type { CompareBlock } from '../contracts';
import { MemoryStore } from '../platform/store/memoryStore';
import { seedIfEmpty } from '../platform/store/seedIfEmpty';
import { seedBundle } from '../seed';

describe('seed bundle integrity', () => {
  const segmentsById = new Map(
    seedBundle.sources.flatMap((source) => source.segments.map((segment) => [segment.id, segment]))
  );
  const evidenceIds = new Set(seedBundle.evidences.map((evidence) => evidence.id));
  const conceptIds = new Set(seedBundle.concepts.map((concept) => concept.id));

  it('每条 Evidence.quote 都是对应 segment.text 的连续子串', () => {
    for (const evidence of seedBundle.evidences) {
      const segment = segmentsById.get(evidence.segmentId);
      expect(segment, `segment ${evidence.segmentId} 应存在`).toBeDefined();
      expect(segment?.sourceId).toBe(evidence.sourceId);
      expect(segment?.text.includes(evidence.quote), `quote 不匹配: ${evidence.id}`).toBe(true);
    }
  });

  it('包含必需概念 Softmax / Attention / 温度采样', () => {
    expect(seedBundle.concepts.map((concept) => concept.name)).toEqual(
      expect.arrayContaining(['Softmax', 'Attention', '温度采样'])
    );
    expect(conceptIds.has('softmax')).toBe(true);
    expect(conceptIds.has('attention')).toBe(true);
    expect(conceptIds.has('temperature-sampling')).toBe(true);
  });

  it('关系端点与 evidenceIds 均可解析', () => {
    expect(seedBundle.relations.length).toBeGreaterThanOrEqual(2);
    for (const relation of seedBundle.relations) {
      expect(conceptIds.has(relation.from), `from 不存在: ${relation.id}`).toBe(true);
      expect(conceptIds.has(relation.to), `to 不存在: ${relation.id}`).toBe(true);
      expect(relation.evidenceIds.length).toBeGreaterThan(0);
      for (const id of relation.evidenceIds) {
        expect(evidenceIds.has(id), `evidenceId 不存在: ${id}`).toBe(true);
      }
    }
  });

  it('种子研究页含两条主引文、对照块两行引文与概念嵌入块', () => {
    const page = seedBundle.pages.find((item) => item.id === 'softmax-where-used');
    expect(page?.title).toBe('Softmax 在哪里用');
    expect(page).toBeDefined();

    const allEvidenceIds = new Set<string>();
    for (const block of page?.blocks ?? []) {
      for (const id of block.evidenceIds) allEvidenceIds.add(id);
      if (block.kind === 'compare') {
        expect(block.rows.length).toBeGreaterThanOrEqual(2);
        for (const row of block.rows) {
          expect(row.evidenceIds.length).toBeGreaterThan(0);
          for (const id of row.evidenceIds) allEvidenceIds.add(id);
        }
      }
    }
    expect(allEvidenceIds.has('ev-cs336-attn-key-dim')).toBe(true);
    expect(allEvidenceIds.has('ev-cs329z-lm-softmax')).toBe(true);
    for (const id of allEvidenceIds) {
      expect(evidenceIds.has(id), `页面引用了不存在的 evidence: ${id}`).toBe(true);
    }

    const compare = page?.blocks.find((block): block is CompareBlock => block.kind === 'compare');
    expect(compare?.rows).toHaveLength(2);
    expect(compare?.rows[0].evidenceIds).toEqual(
      expect.arrayContaining(['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax'])
    );
    expect(compare?.rows[1].evidenceIds).toEqual(
      expect.arrayContaining(['ev-cs336-attn-softmax', 'ev-cs329z-next-token'])
    );

    const embed = page?.blocks.find((block) => block.kind === 'conceptEmbed');
    expect(embed).toBeDefined();
    if (embed && embed.kind === 'conceptEmbed') {
      expect(conceptIds.has(embed.conceptId)).toBe(true);
    }

    const experiment = page?.blocks.find((block) => block.kind === 'experiment');
    expect(experiment).toBeDefined();
  });

  it('seedIfEmpty 将完整种子写入 MemoryStore', async () => {
    const store = new MemoryStore();
    expect(await seedIfEmpty(store, seedBundle)).toBe(true);
    expect(await store.getPages()).toHaveLength(seedBundle.pages.length);
    expect(await store.getConcepts()).toHaveLength(seedBundle.concepts.length);
    expect(await store.getRelations()).toHaveLength(seedBundle.relations.length);
    expect(await store.getSources()).toHaveLength(seedBundle.sources.length);
    expect(await store.getEvidence()).toHaveLength(seedBundle.evidences.length);
    expect((await store.getSession())?.activePageId).toBe('softmax-where-used');
  });
});
