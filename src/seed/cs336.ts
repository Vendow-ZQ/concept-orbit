// CS336 · Lecture 03 短摘录（来源：用户课程笔记 doc/courses/cs336/lecture_03）
// 仅保留支撑演示的最小短片段并标注出处；不复制整段原文。

import type { Evidence, Source } from '../contracts';

export const cs336Source: Source = {
  id: 'cs336-l03',
  title: 'CS336 · Lecture 03 — Architectures & Hyperparameters',
  course: 'CS336',
  kind: 'lecture',
  url: 'https://github.com/stanford-cs336/lectures/blob/main/lecture_03.pdf',
  version: 'Spring 2026 · 2026-04-06',
  segments: [
    {
      id: 'cs336-l03-attn-softmax',
      sourceId: 'cs336-l03',
      label: 'L03 · 1.3 Attention 中的 Softmax',
      text: '现在，我们让每个 Token 的 Query 与其他 Token 的 Key 进行点积。\n\n然后通过 Softmax 将这些分数转换为权重，再利用权重对 Value 进行加权求和。',
    },
    {
      id: 'cs336-l03-softmax-positions',
      sourceId: 'cs336-l03',
      label: 'L03 · 9.1 Transformer 中 Softmax 的两个主要位置',
      text: '| 使用位置 | Softmax 沿哪个维度执行？ | 意义 |\n| --- | --- | --- |\n| Attention | Key / Sequence Dimension | 决定如何分配信息汇总权重 |\n| LM Output | Vocabulary Dimension | 决定下一个 Token 的概率 |',
    },
    {
      id: 'cs336-l03-softmax-def',
      sourceId: 'cs336-l03',
      label: 'L03 · 9.1 Softmax 的定义与性质',
      text: '它将任意实数向量转换成一个正数且总和为1的向量。\n\n它的关键性质是：通过指数函数放大不同候选项之间的相对差异。',
    },
    {
      id: 'cs336-l03-softmax-stability',
      sourceId: 'cs336-l03',
      label: 'L03 · 9.2 为什么 Softmax 会导致训练不稳定',
      text: '因此，如果直接对较大的 Logit 进行指数运算，可能发生 Overflow。\n\n反过来，极小的 Logit 经过指数运算可能下溢为0。',
    },
    {
      id: 'cs336-l03-attn-scale',
      sourceId: 'cs336-l03',
      label: 'L03 · 1.4 为什么需要除以 sqrt(d_k)',
      text: '如果 Head Dimension 很大，Attention Score 的波动范围就可能很大，使 Softmax 过于尖锐，梯度变得很小。',
    },
  ],
};

export const cs336Evidences: Evidence[] = [
  {
    id: 'ev-cs336-attn-softmax',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-attn-softmax',
    quote: '然后通过 Softmax 将这些分数转换为权重，再利用权重对 Value 进行加权求和。',
  },
  {
    id: 'ev-cs336-attn-key-dim',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-softmax-positions',
    quote: '| Attention | Key / Sequence Dimension | 决定如何分配信息汇总权重 |',
  },
  {
    id: 'ev-cs336-softmax-def',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-softmax-def',
    quote: '它将任意实数向量转换成一个正数且总和为1的向量。',
  },
  {
    id: 'ev-cs336-softmax-overflow',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-softmax-stability',
    quote: '如果直接对较大的 Logit 进行指数运算，可能发生 Overflow。',
  },
  {
    id: 'ev-cs336-attn-scale',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-attn-scale',
    quote: '如果 Head Dimension 很大，Attention Score 的波动范围就可能很大，使 Softmax 过于尖锐，梯度变得很小。',
  },
];
