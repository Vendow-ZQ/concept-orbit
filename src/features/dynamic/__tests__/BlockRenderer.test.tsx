import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type {
  Block,
  BlockRendererProps,
  CompareBlock as CompareBlockModel,
  ConceptEmbedBlock as ConceptEmbedBlockModel,
  ExerciseBlock as ExerciseBlockModel,
  ExperimentBlock as ExperimentBlockModel,
  NoteBlock as NoteBlockModel,
  ParagraphBlock as ParagraphBlockModel,
} from '../../../contracts';
import { BlockRenderer } from '../BlockRenderer';

const SAVED_AT = '2026-12-21T00:00:00.000Z';

const compareBlock: CompareBlockModel = {
  id: 'cmp-1',
  kind: 'compare',
  savedAt: SAVED_AT,
  caption: '本地整理',
  title: 'Attention 与生成采样的 Softmax 对照',
  columns: ['Attention（CS336）', '生成采样（CS329Z）'],
  evidenceIds: ['ev-cs336-attn-softmax', 'ev-cs329z-lm-softmax'],
  rows: [
    {
      dimension: '归一化对象',
      left: '对每个 Query 的候选 Key 位置归一化',
      right: '对整个词表的候选 Token 归一化',
      evidenceIds: ['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax'],
    },
    {
      dimension: '权重用途',
      left: '作为对 Value 的加权聚合权重',
      right: '作为下一个 Token 的采样概率分布',
      evidenceIds: ['ev-cs336-attn-softmax', 'ev-cs329z-next-token'],
    },
  ],
};

const experimentBlock: ExperimentBlockModel = {
  id: 'exp-1',
  kind: 'experiment',
  savedAt: SAVED_AT,
  caption: '本地示例',
  title: '温度实验：固定 logits [2, 1, 0]',
  evidenceIds: ['ev-cs329z-temperature-formula', 'ev-cs329z-temperature-shape'],
  params: {
    template: 'softmax.temperature',
    logits: [2, 1, 0],
    temperature: 1,
  },
};

const paragraphBlock: ParagraphBlockModel = {
  id: 'para-1',
  kind: 'paragraph',
  savedAt: SAVED_AT,
  evidenceIds: ['ev-cs336-attn-key-dim'],
  text: '原始段落文字。',
};

const noteBlock: NoteBlockModel = {
  id: 'note-1',
  kind: 'note',
  savedAt: SAVED_AT,
  evidenceIds: [],
  text: '原始笔记。',
};

const conceptBlock: ConceptEmbedBlockModel = {
  id: 'concept-1',
  kind: 'conceptEmbed',
  savedAt: SAVED_AT,
  caption: '概念嵌入',
  conceptId: 'softmax',
  evidenceIds: ['ev-cs336-softmax-def'],
};

const exerciseBlock: ExerciseBlockModel = {
  id: 'ex-1',
  kind: 'exercise',
  savedAt: SAVED_AT,
  evidenceIds: [],
  question: '温度升高后，这组 logits 的分布怎样变化？',
  answer: '更平坦',
  explanation: '温度升高使不同 Token 的概率差异缩小。',
};

function renderRenderer(blocks: Block[], overrides: Partial<BlockRendererProps> = {}) {
  const mocks = {
    onInteractionChange: vi.fn(),
    onKeep: vi.fn(),
    onEditText: vi.fn(),
    onOpenConcept: vi.fn(),
    onOpenEvidence: vi.fn(),
  };
  const props: BlockRendererProps = {
    blocks,
    interactions: {},
    ...mocks,
    ...overrides,
  };
  return { ...render(<BlockRenderer {...props} />), props, mocks };
}

describe('BlockRenderer · 对照块', () => {
  it('两行出处标记点击触发 onOpenEvidence', () => {
    const { props } = renderRenderer([compareBlock]);
    const row1Citation = screen.getByRole('button', { name: /ev-cs336-attn-key-dim/ });
    fireEvent.click(row1Citation);
    expect(props.onOpenEvidence).toHaveBeenCalledWith('ev-cs336-attn-key-dim');

    const row2Citation = screen.getByRole('button', { name: /ev-cs336-attn-softmax/ });
    fireEvent.click(row2Citation);
    expect(props.onOpenEvidence).toHaveBeenCalledWith('ev-cs336-attn-softmax');
    expect(props.onOpenEvidence).toHaveBeenCalledTimes(2);
  });

  it('两列要点与出处标记都可见', () => {
    renderRenderer([compareBlock]);
    expect(screen.getByText('Attention（CS336）')).toBeInTheDocument();
    expect(screen.getByText('生成采样（CS329Z）')).toBeInTheDocument();
    expect(screen.getByText('对每个 Query 的候选 Key 位置归一化')).toBeInTheDocument();
    expect(screen.getByText('对整个词表的候选 Token 归一化')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ev-cs329z-next-token/ })).toBeInTheDocument();
  });

  it('保留到本页把当前证据与说明传给 onKeep', () => {
    const { mocks } = renderRenderer([compareBlock]);
    const noteField = screen.getByLabelText('对照说明');
    fireEvent.change(noteField, { target: { value: '两者归一化维度不同' } });
    fireEvent.click(screen.getByRole('button', { name: '保留到本页' }));
    expect(mocks.onKeep).toHaveBeenCalledTimes(1);
    const [keptBlock, runtime] = mocks.onKeep.mock.calls[0];
    expect(keptBlock.kind).toBe('compare');
    expect(keptBlock.evidenceIds).toEqual([
      'ev-cs336-attn-softmax',
      'ev-cs329z-lm-softmax',
      'ev-cs336-attn-key-dim',
      'ev-cs329z-next-token',
    ]);
    expect(keptBlock.caption).toBe('两者归一化维度不同');
    expect(runtime.observation).toBe('两者归一化维度不同');
  });
});

describe('BlockRenderer · 温度实验块', () => {
  it('滑杆拖动即时更新概率并写入交互态', () => {
    const { props } = renderRenderer([experimentBlock]);
    const slider = screen.getByRole('slider', { name: '温度' }) as HTMLInputElement;
    expect(slider.type).toBe('range');
    expect(slider.min).toBe('0.05');
    expect(slider.max).toBe('2');
    expect(slider.step).toBe('0.05');
    expect(slider.value).toBe('1');
    expect(screen.getByText('本地示例')).toBeInTheDocument();

    const before = Number(
      screen.getByTestId('prob-row-0').getAttribute('data-probability')
    );
    expect(before).toBeCloseTo(0.665241, 5);

    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(screen.getByTestId('temperature-value')).toHaveTextContent('T = 0.5');
    const after = Number(screen.getByTestId('prob-row-0').getAttribute('data-probability'));
    expect(after).toBeCloseTo(0.866813, 5);
    expect(screen.getByTestId('prob-value-0')).toHaveTextContent('0.867');
    expect(props.onInteractionChange).toHaveBeenCalledWith('exp-1', { temperature: 0.5 });

    // 概率条宽度随概率变化
    const fill = screen.getByTestId('prob-row-0').querySelector('.dyn-exp__bar-fill');
    expect(fill).not.toBeNull();
    expect(Number.parseFloat((fill as HTMLElement).style.width)).toBeCloseTo(86.6813, 3);
  });

  it('交互态里的温度覆盖块默认参数（0.7 不重置）', () => {
    renderRenderer([experimentBlock], {
      interactions: { 'exp-1': { temperature: 0.7 } },
    });
    const slider = screen.getByRole('slider', { name: '温度' }) as HTMLInputElement;
    expect(slider.value).toBe('0.7');
    expect(screen.getByTestId('temperature-value')).toHaveTextContent('T = 0.7');
    const p0 = Number(screen.getByTestId('prob-row-0').getAttribute('data-probability'));
    expect(p0).toBeCloseTo(0.770960, 5);
  });

  it('保留到本页把当前温度与观察传给 onKeep', () => {
    const { mocks } = renderRenderer([experimentBlock]);
    const slider = screen.getByRole('slider', { name: '温度' });
    fireEvent.change(slider, { target: { value: '0.7' } });
    fireEvent.change(screen.getByLabelText('实验观察'), {
      target: { value: '温度降低后分布更尖锐' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保留到本页' }));

    expect(mocks.onKeep).toHaveBeenCalledTimes(1);
    const [keptBlock, runtime] = mocks.onKeep.mock.calls[0];
    expect(keptBlock.kind).toBe('experiment');
    expect(keptBlock.params).toEqual({
      template: 'softmax.temperature',
      logits: [2, 1, 0],
      temperature: 0.7,
    });
    expect(keptBlock.observation).toBe('温度降低后分布更尖锐');
    expect(runtime.params?.temperature).toBe(0.7);
    expect(runtime.observation).toBe('温度降低后分布更尖锐');
  });

  it('来源可点击', () => {
    const { props } = renderRenderer([experimentBlock]);
    fireEvent.click(screen.getByRole('button', { name: /ev-cs329z-temperature-formula/ }));
    expect(props.onOpenEvidence).toHaveBeenCalledWith('ev-cs329z-temperature-formula');
  });

  it('缺失证据时提示补充来源，滑杆仍可操作', () => {
    renderRenderer([{ ...experimentBlock, id: 'exp-missing', evidenceIds: [] }]);
    expect(screen.getByText('补充来源')).toBeInTheDocument();
    const slider = screen.getByRole('slider', { name: '温度' });
    fireEvent.change(slider, { target: { value: '0.7' } });
    expect(screen.getByTestId('temperature-value')).toHaveTextContent('T = 0.7');
  });

  it('参数显示保留 1–2 位小数', () => {
    renderRenderer([experimentBlock]);
    expect(screen.getByTestId('temperature-value').textContent).toBe('T = 1.0');
    fireEvent.change(screen.getByRole('slider', { name: '温度' }), {
      target: { value: '0.75' },
    });
    expect(screen.getByTestId('temperature-value').textContent).toBe('T = 0.75');
    fireEvent.change(screen.getByRole('slider', { name: '温度' }), {
      target: { value: '0.7' },
    });
    expect(screen.getByTestId('temperature-value').textContent).toBe('T = 0.7');
  });
});

describe('BlockRenderer · 文本与概念块', () => {
  it('段落块失焦提交 onEditText', () => {
    const { props } = renderRenderer([paragraphBlock]);
    const textarea = screen.getByLabelText('段落内容');
    fireEvent.change(textarea, { target: { value: '修改后的段落' } });
    fireEvent.blur(textarea);
    expect(props.onEditText).toHaveBeenCalledWith('para-1', '修改后的段落');
    expect(props.onEditText).toHaveBeenCalledTimes(1);
  });

  it('笔记块 Enter 提交 onEditText，Shift+Enter 不提交', () => {
    const { props } = renderRenderer([noteBlock]);
    const textarea = screen.getByLabelText('笔记内容');
    fireEvent.change(textarea, { target: { value: '第一行笔记' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(props.onEditText).not.toHaveBeenCalled();
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(props.onEditText).toHaveBeenCalledWith('note-1', '第一行笔记');
    // 失焦不重复提交相同内容
    fireEvent.blur(textarea);
    expect(props.onEditText).toHaveBeenCalledTimes(1);
  });

  it('未修改内容失焦不调用 onEditText', () => {
    const { props } = renderRenderer([paragraphBlock]);
    fireEvent.blur(screen.getByLabelText('段落内容'));
    expect(props.onEditText).not.toHaveBeenCalled();
  });

  it('概念嵌入块点击调用 onOpenConcept', () => {
    const { props } = renderRenderer([conceptBlock]);
    fireEvent.click(screen.getByRole('button', { name: /打开概念/ }));
    expect(props.onOpenConcept).toHaveBeenCalledWith('softmax');
  });

  it('练习块（P1 占位）渲染题目与提交反馈', () => {
    renderRenderer([exerciseBlock]);
    expect(screen.getByText('温度升高后，这组 logits 的分布怎样变化？')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('练习答案'), { target: { value: '更平坦' } });
    fireEvent.click(screen.getByRole('button', { name: '提交答案' }));
    expect(screen.getByRole('status')).toHaveTextContent('已记录本次作答');
    expect(screen.getByText('温度升高使不同 Token 的概率差异缩小。')).toBeInTheDocument();
  });

  it('按 blocks 顺序渲染并带 data-block-id', () => {
    const { container } = renderRenderer([paragraphBlock, compareBlock, experimentBlock]);
    const sections = Array.from(container.querySelectorAll('[data-block-id]')).map((node) =>
      node.getAttribute('data-block-id')
    );
    expect(sections).toEqual(['para-1', 'cmp-1', 'exp-1']);
  });
});
