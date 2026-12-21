// CS329Z · Lecture 02 短摘录（来源：用户课程笔记 doc/courses/cs329z/lecture_02）
// 仅保留支撑演示的最小短片段并标注出处；不复制整段原文。

import type { Evidence, Source } from '../contracts';

export const cs329zSource: Source = {
  id: 'cs329z-l02',
  title: 'CS329Z · Lecture 02 — LLMs for Builders',
  course: 'CS329Z',
  kind: 'lecture',
  url: 'https://web.stanford.edu/class/cs329z/slides/lecture02.pdf',
  version: 'Fall 2026 · 2026-09-28',
  segments: [
    {
      id: 'cs329z-l02-softmax-vocab',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.2 Logits 与词表 Softmax',
      text: 'Logits 可以是任意实数，可能为正数，也可能为负数，因此不能直接将它们理解为概率。我们通过 Softmax 函数，将它们转化为所有数值都在 0 到 1 之间、总和为 1 的概率分布。',
    },
    {
      id: 'cs329z-l02-next-token',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.2 自回归生成与解码策略',
      text: '模型输出的是下一步所有可能 Token 的概率分布，Decoding Strategy（解码策略）决定最终从这个分布中选择哪个 Token。',
    },
    {
      id: 'cs329z-l02-temperature-formula',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.3 Temperature 的数学原理',
      text: 'Temperature 不是模型的创造力参数，也不是智能程度参数。它的本质是对 Logits 进行缩放。\n\npᵢ(T) = exp(zᵢ / T) / ∑ⱼ exp(zⱼ / T)',
    },
    {
      id: 'cs329z-l02-temperature',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.3 Temperature 对分布的影响',
      text: '当 Temperature 较低时，原本具有较高 Logit 的 Token 会获得更大的相对优势，分布更加尖锐。当 Temperature 较高时，不同 Token 的概率差异缩小，分布更加平坦。',
    },
    {
      id: 'cs329z-l02-attn-softmax',
      sourceId: 'cs329z-l02',
      label: 'L02 · 2.2 Attention 的逐行 Softmax',
      text: '第二步，将这些分数除以 `√dₖ`，再经过 Softmax，将每一行变成权重分布。\n\n第三步，用这个权重矩阵乘以 `V`，得到经过上下文信息聚合的输出。',
    },
    {
      id: 'cs329z-l02-causal-mask',
      sourceId: 'cs329z-l02',
      label: 'L02 · 2.2 Causal Attention Matrix',
      text: '每行对应当前 Token 可访问的位置。右上角被 Mask 屏蔽，实际注意力权重还要对可见分数做 Softmax。',
    },
    {
      id: 'cs329z-l02-kv-cache',
      sourceId: 'cs329z-l02',
      label: 'L02 · 4.2 KV Cache 与 Attention',
      text: '在标准 Attention 中，每次 Decode 时，新 Token 的 Query 仍然需要与历史的 Keys 进行匹配，并使用历史 Values 得到输出。',
    },
    {
      id: 'cs329z-l02-language-model',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.2 Logits 与语言模型',
      text: '模型并不是直接从某个数据库里面查出 Paris，也不是在参数中找到一条完整的句子。模型会进行一系列矩阵计算，最终为词表 Vocabulary 中的每一个 Token 输出一个分数。\n\n这些原始分数被称为 Logits。',
    },
    {
      id: 'cs329z-l02-autoregressive',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.2 Autoregressive Generation',
      text: '选择完毕之后，被选中的 Token 会被追加到原有序列，成为下一步计算的输入。\n\n这就是 Autoregressive Generation（自回归生成）。',
    },
    {
      id: 'cs329z-l02-decoding',
      sourceId: 'cs329z-l02',
      label: 'L02 · 1.3 Sampling 与解码参数',
      text: 'Sampling（采样）不一定选择概率最高的 Token，而是根据概率分布进行随机抽取。\n\nTemperature、Top-k 和 Top-p 都是用于控制这种生成行为的常见参数。',
    },
    {
      id: 'cs329z-l02-cross-entropy',
      sourceId: 'cs329z-l02',
      label: 'L02 · 3.1 Cross-Entropy Loss 与 Perplexity',
      text: 'L = −ln(0.50) ≈ 0.693\n\n对于一整段文本，Perplexity 反映模型对真实 Token 序列的平均预测困惑程度。',
    },
    {
      id: 'cs329z-l02-attention-role',
      sourceId: 'cs329z-l02',
      label: 'L02 · 2.2 Attention 的作用与 Transformer Block',
      text: 'Attention 不是简单地从上下文复制文字，而是在学习如何将其他位置的信息，以不同权重融合进当前位置的表示之中。\n\n而一个 Transformer Block 不只有 Attention。它还包含 FFN（前馈神经网络）、Residual Connection（残差连接）以及 Normalization（归一化）等组件。',
    },
  ],
};

export const cs329zEvidences: Evidence[] = [
  {
    id: 'ev-cs329z-lm-softmax',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-softmax-vocab',
    quote: '我们通过 Softmax 函数，将它们转化为所有数值都在 0 到 1 之间、总和为 1 的概率分布。',
  },
  {
    id: 'ev-cs329z-next-token',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-next-token',
    quote:
      '模型输出的是下一步所有可能 Token 的概率分布，Decoding Strategy（解码策略）决定最终从这个分布中选择哪个 Token。',
  },
  {
    id: 'ev-cs329z-temperature-formula',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-temperature-formula',
    quote: 'pᵢ(T) = exp(zᵢ / T) / ∑ⱼ exp(zⱼ / T)',
  },
  {
    id: 'ev-cs329z-temperature-shape',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-temperature',
    quote:
      '当 Temperature 较低时，原本具有较高 Logit 的 Token 会获得更大的相对优势，分布更加尖锐。当 Temperature 较高时，不同 Token 的概率差异缩小，分布更加平坦。',
  },
  {
    id: 'ev-cs329z-attn-row-softmax',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-attn-softmax',
    quote: '第二步，将这些分数除以 `√dₖ`，再经过 Softmax，将每一行变成权重分布。',
  },
  {
    id: 'ev-cs329z-causal-mask',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-causal-mask',
    quote: '每行对应当前 Token 可访问的位置。右上角被 Mask 屏蔽，实际注意力权重还要对可见分数做 Softmax。',
  },
  {
    id: 'ev-cs329z-kv-cache',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-kv-cache',
    quote:
      '在标准 Attention 中，每次 Decode 时，新 Token 的 Query 仍然需要与历史的 Keys 进行匹配，并使用历史 Values 得到输出。',
  },
  {
    id: 'ev-cs329z-logits',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-language-model',
    quote:
      '模型会进行一系列矩阵计算，最终为词表 Vocabulary 中的每一个 Token 输出一个分数。',
  },
  {
    id: 'ev-cs329z-autoregressive',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-autoregressive',
    quote: '选择完毕之后，被选中的 Token 会被追加到原有序列，成为下一步计算的输入。',
  },
  {
    id: 'ev-cs329z-sampling',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-decoding',
    quote: 'Sampling（采样）不一定选择概率最高的 Token，而是根据概率分布进行随机抽取。',
  },
  {
    id: 'ev-cs329z-decoding-params',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-decoding',
    quote: 'Temperature、Top-k 和 Top-p 都是用于控制这种生成行为的常见参数。',
  },
  {
    id: 'ev-cs329z-cross-entropy',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-cross-entropy',
    quote: '对于一整段文本，Perplexity 反映模型对真实 Token 序列的平均预测困惑程度。',
  },
  {
    id: 'ev-cs329z-attention-role',
    sourceId: 'cs329z-l02',
    segmentId: 'cs329z-l02-attention-role',
    quote:
      'Attention 不是简单地从上下文复制文字，而是在学习如何将其他位置的信息，以不同权重融合进当前位置的表示之中。',
  },
];
