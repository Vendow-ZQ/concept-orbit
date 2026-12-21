import { describe, expect, it } from 'vitest';
import type { ParagraphBlock, RuntimeBlock } from '../../../contracts';
import { makePage, makeParagraphBlock, TEST_TIME } from '../../../test/fixtures';
import {
  applyKeptBlock,
  buildGenerationContext,
  mergeKeptBlock,
  resolveActionFromQuestion,
  runtimeBlockToBlock,
} from '../actions';

function paragraph(overrides: Partial<ParagraphBlock> = {}): ParagraphBlock {
  return makeParagraphBlock({
    id: 'blk-p1',
    text: '同一个 Softmax 在 Attention 与生成采样中的区别。',
    evidenceIds: ['ev-a', 'ev-b'],
    ...overrides,
  });
}

describe('resolveActionFromQuestion', () => {
  it('把常见同义请求映射到本地示例动作', () => {
    expect(resolveActionFromQuestion('试一下温度')).toBe('experiment');
    expect(resolveActionFromQuestion('把 temperature 调低会怎样？')).toBe('experiment');
    expect(resolveActionFromQuestion('用其他来源对照')).toBe('compare');
    expect(resolveActionFromQuestion('这里和生成采样的 Softmax 有什么区别')).toBe('compare');
    expect(resolveActionFromQuestion('解释一下这段话')).toBe('explain');
    expect(resolveActionFromQuestion('更新概念')).toBe('wikiUpdate');
    expect(resolveActionFromQuestion('今天天气怎么样')).toBeNull();
    expect(resolveActionFromQuestion('   ')).toBeNull();
  });
});

describe('buildGenerationContext', () => {
  it('选区动作携带选中文字、段落证据与本轮资料快照', () => {
    const selected = ['cs336-l03', 'cs329z-l02'];
    const ctx = buildGenerationContext({
      paragraph: paragraph(),
      selectionText: '  按 token 维度做 Softmax  ',
      selectedSourceIds: selected,
    });
    expect(ctx.paragraphText).toBe('按 token 维度做 Softmax');
    expect(ctx.selectedEvidenceIds).toEqual(['ev-a', 'ev-b']);
    expect(ctx.selectedSourceIds).toEqual(['cs336-l03', 'cs329z-l02']);

    // 之后移除资料不改变已构造的上下文
    selected.pop();
    expect(ctx.selectedSourceIds).toEqual(['cs336-l03', 'cs329z-l02']);
    expect(ctx.selectedEvidenceIds).not.toBe(undefined);
  });

  it('没有选区时使用段落全文；没有段落时给出空证据列表', () => {
    const ctx = buildGenerationContext({
      paragraph: paragraph(),
      selectedSourceIds: ['cs329z-l02'],
    });
    expect(ctx.paragraphText).toBe('同一个 Softmax 在 Attention 与生成采样中的区别。');
    expect(ctx.selectedEvidenceIds).toEqual(['ev-a', 'ev-b']);

    const empty = buildGenerationContext({ selectedSourceIds: [] });
    expect(empty.selectedEvidenceIds).toEqual([]);
    expect(empty.paragraphText).toBeUndefined();
    expect(empty.selectedSourceIds).toEqual([]);
  });
});

describe('runtimeBlockToBlock / applyKeptBlock', () => {
  it('把运行中的实验块连同参数、证据、说明转成持久块', () => {
    const runtime: RuntimeBlock = {
      blockId: 'run-exp',
      kind: 'experiment',
      status: 'done',
      evidenceIds: ['ev-temp-1', 'ev-temp-2'],
      props: {
        title: '温度实验',
        template: 'softmax.temperature',
        logits: [2, 1, 0],
        initialTemperature: 1,
        observation: '流式说明',
        caption: '本地示例',
      },
    };
    const block = runtimeBlockToBlock(runtime, {
      params: { template: 'softmax.temperature', logits: [2, 1, 0], temperature: 0.7 },
      observation: '用户观察',
    });
    expect(block).toMatchObject({
      id: 'run-exp',
      kind: 'experiment',
      title: '温度实验',
      caption: '本地示例',
      evidenceIds: ['ev-temp-1', 'ev-temp-2'],
      params: { template: 'softmax.temperature', logits: [2, 1, 0], temperature: 0.7 },
      observation: '用户观察',
    });
    expect(block.savedAt).toBeTruthy();
  });

  it('保留运行中的对照块时规范两列与行数据', () => {
    const runtime: RuntimeBlock = {
      blockId: 'run-compare',
      kind: 'compare',
      status: 'done',
      evidenceIds: ['ev-a'],
      props: {
        title: '对照',
        columns: ['Attention', '生成采样'],
        rows: [{ dimension: '对象', left: 'Key', right: 'Token', evidenceIds: ['ev-a'] }],
      },
    };
    const block = runtimeBlockToBlock(runtime);
    expect(block.kind).toBe('compare');
    if (block.kind === 'compare') {
      expect(block.columns).toEqual(['Attention', '生成采样']);
      expect(block.rows[0]).toEqual({
        dimension: '对象',
        left: 'Key',
        right: 'Token',
        evidenceIds: ['ev-a'],
      });
    }
  });

  it('新块插到锚点段落之后；同 id 则原位更新', () => {
    const page = makePage({
      blocks: [
        paragraph({ id: 'p1' }),
        paragraph({ id: 'p2', text: '第二段', evidenceIds: [] }),
      ],
    });
    const inserted = runtimeBlockToBlock({
      blockId: 'kept-exp',
      kind: 'experiment',
      status: 'done',
      evidenceIds: ['ev-temp'],
      props: { template: 'softmax.temperature', logits: [2, 1, 0], initialTemperature: 1 },
    });
    const next = applyKeptBlock(page, inserted, 'p1');
    expect(next.blocks.map((block) => block.id)).toEqual(['p1', 'kept-exp', 'p2']);
    expect(next.updatedAt).not.toBe(TEST_TIME);

    expect(inserted.kind).toBe('experiment');
    const updated = applyKeptBlock(
      next,
      inserted.kind === 'experiment' ? { ...inserted, observation: '更新后的观察' } : inserted,
      'p1'
    );
    expect(updated.blocks).toHaveLength(3);
    const kept = updated.blocks.find((block) => block.id === 'kept-exp');
    expect(kept?.kind === 'experiment' ? kept.observation : undefined).toBe('更新后的观察');
  });

  it('已保存实验块保留时合并参数与观察', () => {
    const page = makePage();
    const saved = runtimeBlockToBlock({
      blockId: 'saved-exp',
      kind: 'experiment',
      status: 'done',
      evidenceIds: ['ev-temp'],
      props: { template: 'softmax.temperature', logits: [2, 1, 0], initialTemperature: 1 },
    });
    const merged = mergeKeptBlock(saved, {
      params: { template: 'softmax.temperature', logits: [2, 1, 0], temperature: 0.5 },
      observation: '更低温度更尖锐',
    });
    expect(merged.kind === 'experiment' ? merged.params.temperature : undefined).toBe(0.5);
    expect(merged.kind === 'experiment' ? merged.observation : undefined).toBe('更低温度更尖锐');
    expect(applyKeptBlock(page, merged).blocks).toHaveLength(2);
  });
});
