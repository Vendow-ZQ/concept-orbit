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
    {
      id: 'cs336-l03-transformer-overview',
      sourceId: 'cs336-l03',
      label: 'L03 · 1.1 Transformer 的整体结构',
      text: '现代 GPT/LLaMA 类自回归语言模型主要采用 Decoder-only 结构。\n\n每个 Token ID 从 Embedding Table 中取出一行。\n\n这些向量会随着 Transformer 层不断计算而改变。一个 Token 最开始对应的 Embedding 是词表中固定的一行，而经过若干 Attention 和 FFN 之后，其表示会包含上下文信息。',
    },
    {
      id: 'cs336-l03-qkv',
      sourceId: 'cs336-l03',
      label: 'L03 · 1.3 Q、K、V 的计算',
      text: 'Q、K、V 并不是三个独立的模型，也不是 Tokenizer 的直接输出。\n\n它们是将同一个输入张量 $X$ 通过三组不同的可训练矩阵进行线性变换得到的。',
    },
    {
      id: 'cs336-l03-attn-dynamic',
      sourceId: 'cs336-l03',
      label: 'L03 · 1.4 一次 Attention 计算',
      text: 'Attention 就是这样得到新的向量的。它根据相关性动态地汇总其他位置的信息。\n\n其中 $M$ 是 Attention Mask。',
    },
    {
      id: 'cs336-l03-residual',
      sourceId: 'cs336-l03',
      label: 'L03 · 2.2 Residual Connection',
      text: '现在将每层函数从 $y=F(x)$ 变成 $y=x+F(x)$。\n\n也就是说，每层不再必须重新构建整个表示，而是在原有表示基础上学习一个增量。',
    },
    {
      id: 'cs336-l03-layernorm',
      sourceId: 'cs336-l03',
      label: 'L03 · 3.2 LayerNorm 的数学本质',
      text: '这使数据的均值接近0、方差接近1。\n\n在语言模型中，LayerNorm 通常独立地处理每个 Token 位置的 Hidden Dimension，并不会把整个 Batch 或整篇文章的 Token 混在一起求平均。',
    },
    {
      id: 'cs336-l03-ffn',
      sourceId: 'cs336-l03',
      label: 'L03 · 4.1 Attention 与 FFN 的分工',
      text: 'Attention 主要负责 Token 之间的信息交互：\n\n而 FFN 则独立地对每一个 Token 当前的向量进行更加丰富的非线性特征变换：\n\n可以用「交流信息」和「处理信息」建立直觉：Attention 主要解决跨位置的信息路由问题，FFN 主要解决特征的非线性变换问题。',
    },
    {
      id: 'cs336-l03-rope',
      sourceId: 'cs336-l03',
      label: 'L03 · 6.1 Transformer 的位置问题',
      text: '最原始的无位置编码、无遮挡的 Self-Attention，仅仅对不同向量进行点积、归一化和加权求和。如果我们重新排列输入向量，输出也会相应重新排列，却缺少独立的绝对和相对位置标记。\n\nRoPE：根据位置旋转 Query 和 Key 向量。',
    },
    {
      id: 'cs336-l03-kv-cache',
      sourceId: 'cs336-l03',
      label: 'L03 · 10.2 KV Cache 的本质',
      text: '因为未来的 Token 需要查询历史 Token 提供的 Key 和 Value；历史 Query 已经完成了它当时的信息汇总任务，未来的标准自回归 Attention 不需要反复读取历史 Query。\n\nKV Cache 用存储资源换取计算资源。',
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
  {
    id: 'ev-cs336-transformer-decoder',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-transformer-overview',
    quote: '现代 GPT/LLaMA 类自回归语言模型主要采用 Decoder-only 结构。',
  },
  {
    id: 'ev-cs336-token-embedding',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-transformer-overview',
    quote: '每个 Token ID 从 Embedding Table 中取出一行',
  },
  {
    id: 'ev-cs336-embedding-context',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-transformer-overview',
    quote:
      '这些向量会随着 Transformer 层不断计算而改变。一个 Token 最开始对应的 Embedding 是词表中固定的一行，而经过若干 Attention 和 FFN 之后，其表示会包含上下文信息。',
  },
  {
    id: 'ev-cs336-qkv-linear',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-qkv',
    quote: 'Q、K、V 并不是三个独立的模型，也不是 Tokenizer 的直接输出。',
  },
  {
    id: 'ev-cs336-qkv-projection',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-qkv',
    quote: '它们是将同一个输入张量 $X$ 通过三组不同的可训练矩阵进行线性变换得到的。',
  },
  {
    id: 'ev-cs336-attn-dynamic',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-attn-dynamic',
    quote: 'Attention 就是这样得到新的向量的。它根据相关性动态地汇总其他位置的信息。',
  },
  {
    id: 'ev-cs336-attn-mask',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-attn-dynamic',
    quote: '其中 $M$ 是 Attention Mask。',
  },
  {
    id: 'ev-cs336-residual-formula',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-residual',
    quote: '也就是说，每层不再必须重新构建整个表示，而是在原有表示基础上学习一个增量。',
  },
  {
    id: 'ev-cs336-layernorm-scope',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-layernorm',
    quote:
      '在语言模型中，LayerNorm 通常独立地处理每个 Token 位置的 Hidden Dimension，并不会把整个 Batch 或整篇文章的 Token 混在一起求平均。',
  },
  {
    id: 'ev-cs336-ffn-role',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-ffn',
    quote: '而 FFN 则独立地对每一个 Token 当前的向量进行更加丰富的非线性特征变换',
  },
  {
    id: 'ev-cs336-ffn-routing',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-ffn',
    quote: 'Attention 主要解决跨位置的信息路由问题，FFN 主要解决特征的非线性变换问题。',
  },
  {
    id: 'ev-cs336-rope-position',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-rope',
    quote:
      '如果我们重新排列输入向量，输出也会相应重新排列，却缺少独立的绝对和相对位置标记。',
  },
  {
    id: 'ev-cs336-rope-def',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-rope',
    quote: 'RoPE：根据位置旋转 Query 和 Key 向量。',
  },
  {
    id: 'ev-cs336-kv-cache-tradeoff',
    sourceId: 'cs336-l03',
    segmentId: 'cs336-l03-kv-cache',
    quote: 'KV Cache 用存储资源换取计算资源。',
  },
];
