// 种子概念：Softmax、Attention、温度采样

import type { Concept } from '../contracts';

const SEED_TIME = '2026-12-21T00:00:00.000Z';

export const seedConcepts: Concept[] = [
  {
    id: 'softmax',
    name: 'Softmax',
    aliases: ['Softmax 归一化', 'softmax 函数', '归一化指数函数'],
    wiki: {
      summary: '把一组实数分数转换成总和为 1 的正权重；每个输出由所有候选项的相对分差决定。',
      sections: [
        {
          heading: '定义',
          body: 'Softmax 对每个分数取指数后除以全部指数之和，输出均为正且总和为 1。给整组 logits 加同一常数不改变结果，数值实现中通常先减去最大值以防溢出。',
        },
        {
          heading: '在 Transformer 中的位置',
          body: 'Attention 中沿 Key / Sequence 维度对每个 Query 的候选位置归一化，得到对 Value 的聚合权重；LM Output 中沿 Vocabulary 维度对候选 Token 归一化，得到下一个 Token 的概率分布。',
        },
        {
          heading: '与温度的关系',
          body: '生成采样可在 Softmax 前把 logits 除以温度 T：T 越小分布越尖锐，T 越大分布越平坦；T = 1 时退化为标准 Softmax。',
        },
      ],
      revision: 1,
      updatedAt: SEED_TIME,
      updatedBy: 'seed',
    },
  },
  {
    id: 'attention',
    name: 'Attention',
    aliases: ['注意力机制', '缩放点积注意力', 'Self-Attention'],
    wiki: {
      summary: '根据 Query 与 Key 的关联分数分配权重，再对 Value 向量做加权聚合，让一个 Token 吸收上下文信息。',
      sections: [
        {
          heading: '计算过程',
          body: 'Q = XW_Q、K = XW_K、V = XW_V；先计算 QKᵀ/√d_k 并按需加 Mask，再逐行做 Softmax 得到权重，最后对 V 加权求和。',
        },
        {
          heading: '归一化对象',
          body: 'Softmax 在每一行上执行，对当前 Query 可见的候选 Key 位置归一化；因果注意力中未来位置被 Mask 屏蔽，不参与归一化。',
        },
        {
          heading: '工程关联',
          body: '序列变长时完整注意力矩阵按 O(n²) 增长；KV Cache 复用历史位置的 K、V，减少 Decode 阶段的重复计算。',
        },
      ],
      revision: 1,
      updatedAt: SEED_TIME,
      updatedBy: 'seed',
    },
  },
  {
    id: 'temperature-sampling',
    name: '温度采样',
    aliases: ['Temperature Sampling', 'Temperature', '温度缩放'],
    wiki: {
      summary: '在采样前用温度 T 缩放 logits，改变概率分布的尖锐程度，从而调节生成的随机性。',
      sections: [
        {
          heading: '数学形式',
          body: 'p_i(T) = exp(z_i / T) / Σ_j exp(z_j / T)。温度 T 只缩放 logits，不改变候选集合本身。',
        },
        {
          heading: '效果',
          body: 'T < 1 时高分候选的相对优势被放大，分布更尖锐；T > 1 时不同候选的概率差异缩小，分布更平坦。',
        },
        {
          heading: '与 Top-k / Top-p 的关系',
          body: '温度采样常与 Top-k、Top-p 等截断策略配合：先缩放并归一化，再限制候选集合，最后在剩余候选中采样。',
        },
      ],
      revision: 1,
      updatedAt: SEED_TIME,
      updatedBy: 'seed',
    },
  },
];
