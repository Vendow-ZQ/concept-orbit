// 种子关系：每条关系携带可解析的 evidenceIds
// prereq: from(基础) -> to(依赖它的概念)；applies: from(概念) -> to(使用它的方法)；related: 无向

import type { Relation } from '../contracts';

export const seedRelations: Relation[] = [
  {
    id: 'rel-softmax-prereq-attention',
    from: 'softmax',
    to: 'attention',
    kind: 'prereq',
    evidenceIds: [
      'ev-cs336-attn-softmax',
      'ev-cs336-attn-key-dim',
      'ev-cs329z-attn-row-softmax',
    ],
    origin: 'seed',
  },
  {
    id: 'rel-softmax-applies-temperature-sampling',
    from: 'softmax',
    to: 'temperature-sampling',
    kind: 'applies',
    evidenceIds: [
      'ev-cs329z-lm-softmax',
      'ev-cs329z-temperature-formula',
      'ev-cs329z-temperature-shape',
    ],
    origin: 'seed',
  },
  {
    id: 'rel-attention-related-temperature-sampling',
    from: 'attention',
    to: 'temperature-sampling',
    kind: 'related',
    evidenceIds: ['ev-cs329z-attn-row-softmax', 'ev-cs329z-next-token'],
    manualReason: '两者都在 Transformer 中使用 Softmax，但归一化对象分别是候选 Key 位置与候选 Token。',
    origin: 'seed',
  },
];
