// 种子研究页「Softmax 在哪里用」
// 含两条可点击引文（CS336 Attention 对 key 位置归一化；CS329Z 生成采样对候选 token 归一化）、
// 对照块两行引文、温度实验块与概念嵌入块。

import type { ResearchPage } from '../contracts';

const SEED_TIME = '2026-12-21T00:00:00.000Z';

export const seedPages: ResearchPage[] = [
  {
    id: 'softmax-where-used',
    title: 'Softmax 在哪里用',
    sourceIds: ['cs336-l03', 'cs329z-l02'],
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
    blocks: [
      {
        id: 'blk-softmax-intro',
        kind: 'paragraph',
        savedAt: SEED_TIME,
        caption: '本地整理 · 导语',
        evidenceIds: ['ev-cs336-attn-key-dim', 'ev-cs329z-lm-softmax'],
        text: '同一个 Softmax，在 Attention 里对每个 Query 的候选 Key 位置归一化，在生成采样里对整个词表的候选 Token 归一化。点开下面两处引文，核对各自归一化的对象。',
      },
      {
        id: 'blk-softmax-compare',
        kind: 'compare',
        savedAt: SEED_TIME,
        title: 'Attention 与生成采样的 Softmax 对照',
        columns: ['Attention（CS336）', '生成采样（CS329Z）'],
        evidenceIds: ['ev-cs336-attn-softmax', 'ev-cs329z-lm-softmax'],
        rows: [
          {
            dimension: '归一化对象',
            left: '每个 Query 对所有候选 Key 位置归一化',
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
      },
      {
        id: 'blk-softmax-temperature',
        kind: 'experiment',
        savedAt: SEED_TIME,
        title: '温度实验：固定 logits [2, 1, 0]',
        caption: '本地示例',
        evidenceIds: ['ev-cs329z-temperature-formula', 'ev-cs329z-temperature-shape'],
        params: {
          template: 'softmax.temperature',
          logits: [2, 1, 0],
          temperature: 1,
        },
      },
      {
        id: 'blk-softmax-concept',
        kind: 'conceptEmbed',
        savedAt: SEED_TIME,
        conceptId: 'softmax',
        caption: '概念嵌入',
        evidenceIds: ['ev-cs336-softmax-def', 'ev-cs329z-lm-softmax'],
      },
    ],
  },
];
