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
];
