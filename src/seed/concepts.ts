// 种子概念：从 Softmax / Attention 扩展为覆盖 Transformer 全链路的 22 个词条。
// 每个词条包含摘要、分节解释、可选富内容块（公式 / 动态图 / 代码 / 表格 / 图片 / 视频 / 概念链接）
// 与右侧资源（本地课程文件、网络链接、GitHub 引用）。

import type {
  Concept,
  ConceptGroup,
  ConceptResource,
  Id,
  WikiBlock,
  WikiDoc,
  WikiSection,
} from '../contracts';

const SEED_TIME = '2026-12-21T00:00:00.000Z';

const MEDIA = (name: string): string => `media/${name}`;

const CS336_PDF = 'https://github.com/stanford-cs336/lectures/blob/main/lecture_03.pdf';
const CS336_VIDEO = 'https://www.youtube.com/watch?v=lVynu4bo1rY';
const CS336_ASSIGNMENT = 'https://github.com/stanford-cs336/assignment1-basics';
const CS329Z_VIDEO = 'https://www.youtube.com/watch?v=Vr1NzH8bT44';
const CS329Z_SLIDES = 'https://web.stanford.edu/class/cs329z/slides/lecture02.pdf';
const NANOGPT_MODEL = 'https://github.com/karpathy/nanoGPT/blob/master/model.py';
const ATTENTION_PAPER = 'https://arxiv.org/abs/1706.03762';
const SDPA_DOCS =
  'https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html';

const formula = (latex: string, caption?: string): WikiBlock => ({
  kind: 'formula',
  latex,
  caption,
});
const image = (src: string, alt: string, caption?: string, href?: string): WikiBlock => ({
  kind: 'image',
  src,
  alt,
  caption,
  href,
});
const youtube = (
  videoId: string,
  title: string,
  channel?: string,
  url?: string,
  caption?: string
): WikiBlock => ({ kind: 'youtube', videoId, title, channel, url, caption });
const notebook = (
  language: 'javascript' | 'python',
  code: string,
  title?: string,
  caption?: string,
  runnable = true
): WikiBlock => ({ kind: 'notebook', language, code, title, caption, runnable });
const lab = (
  demo: 'softmax-temperature' | 'attention-scaling',
  title?: string,
  caption?: string
): WikiBlock => ({ kind: 'functionLab', demo, title, caption });
const links = (conceptIds: Id[], title?: string): WikiBlock => ({
  kind: 'conceptLinks',
  conceptIds,
  title,
});
const callout = (
  variant: 'insight' | 'tip' | 'warning',
  title: string,
  text: string
): WikiBlock => ({ kind: 'callout', variant, title, text });
const table = (
  headers: string[],
  rows: string[][],
  caption?: string,
  highlightColumn?: number
): WikiBlock => ({ kind: 'table', headers, rows, caption, highlightColumn });
const localRes = (
  id: string,
  title: string,
  evidenceId: Id,
  meta: string,
  description?: string
): ConceptResource => ({ id, kind: 'local', title, evidenceId, meta, description });
const webRes = (
  id: string,
  title: string,
  href: string,
  meta: string,
  description?: string
): ConceptResource => ({ id, kind: 'web', title, href, meta, description });
const ghRes = (
  id: string,
  title: string,
  href: string,
  meta: string,
  description?: string
): ConceptResource => ({ id, kind: 'github', title, href, meta, description });
const ytRes = (
  id: string,
  title: string,
  href: string,
  meta: string,
  description?: string
): ConceptResource => ({ id, kind: 'youtube', title, href, meta, description });

const baseResources = {
  cs336Pdf: ghRes(
    'res-cs336-pdf',
    'CS336 · Lecture 03 官方讲义 PDF',
    CS336_PDF,
    'stanford-cs336/lectures',
    '现代 LLM 架构、Attention、Softmax、KV Cache 与训练稳定性。'
  ),
  cs336Video: ytRes(
    'res-cs336-video',
    'CS336 Lecture 03 官方录像',
    CS336_VIDEO,
    'Stanford Online · YouTube',
    '课堂完整录像，覆盖 Attention、Residual、Norm、FFN、RoPE 与 KV Cache。'
  ),
  cs336Assignment: ghRes(
    'res-cs336-assignment',
    'CS336 Assignment 1 · Building a Transformer from Scratch',
    CS336_ASSIGNMENT,
    'stanford-cs336/assignment1-basics',
    '从零实现 Transformer、Attention 与训练循环。'
  ),
  cs329zSlides: webRes(
    'res-cs329z-slides',
    'CS329Z · Lecture 02 官方课件 PDF',
    CS329Z_SLIDES,
    'web.stanford.edu/class/cs329z',
    'LLM for Builders：概率、解码、Attention、训练与推理。'
  ),
  cs329zVideo: ytRes(
    'res-cs329z-video',
    'CS329Z Lecture 02 官方录像',
    CS329Z_VIDEO,
    'Stanford Engineering AI Agents · YouTube',
    '从 Agent Builder 视角理解 LLM 的概率特性、解码与 KV Cache。'
  ),
  nanogpt: ghRes(
    'res-nanogpt',
    'karpathy/nanoGPT · model.py',
    NANOGPT_MODEL,
    'github.com/karpathy/nanoGPT',
    '用几百行 PyTorch 实现 GPT 的 Causal Self-Attention 与 Transformer Block。'
  ),
  attentionPaper: webRes(
    'res-attention-paper',
    'Attention Is All You Need（arXiv:1706.03762）',
    ATTENTION_PAPER,
    'arXiv · Vaswani et al. 2017',
    'Transformer 原始论文：缩放点积注意力、多头注意力与位置编码。'
  ),
  sdpaDocs: webRes(
    'res-sdpa-docs',
    'PyTorch · scaled_dot_product_attention 文档',
    SDPA_DOCS,
    'pytorch.org/docs',
    '融合实现、因果掩码与 FlashAttention 后端说明。'
  ),
};

function makeConcept(
  id: Id,
  name: string,
  aliases: string[],
  group: ConceptGroup,
  icon: string,
  summary: string,
  sections: WikiSection[],
  resources: ConceptResource[]
): Concept {
  const wiki: WikiDoc = {
    summary,
    sections,
    revision: 1,
    updatedAt: SEED_TIME,
    updatedBy: 'seed',
    resources,
  };
  return { id, name, aliases, group, icon, wiki };
}

export const seedConcepts: Concept[] = [
  makeConcept(
    'attention',
    'Attention',
    ['注意力机制', '注意力', 'Attention Mechanism'],
    'attention',
    'A',
    '根据 Query 与 Key 的关联分数分配权重，再对 Value 向量做加权聚合，让一个 Token 吸收上下文信息。',
    [
      {
        heading: '计算过程',
        body: 'Q = XW_Q、K = XW_K、V = XW_V；先计算 QKᵀ/√d_k 并按需加 Mask，再逐行做 Softmax 得到权重，最后对 V 加权求和。',
        blocks: [
          formula(
            '\\operatorname{Attention}(Q,K,V)=\\operatorname{softmax}\\!\\left(\\frac{QK^{\\mathsf T}}{\\sqrt{d_k}}+M\\right)V',
            '缩放点积注意力（Scaled Dot-Product Attention）：M 为 Attention Mask，d_k 为 Key 的维度。'
          ),
          image(
            MEDIA('attention-qkv.svg'),
            'Attention 计算流程图：Q、K、V 经过打分、缩放、掩码、Softmax 与加权求和',
            '图：Q、K、V 如何协作完成一次 Attention。点击图片打开原始论文。',
            ATTENTION_PAPER
          ),
          callout(
            'insight',
            '直觉',
            'Attention 不是从上下文复制文字，而是学习如何把其他位置的信息按不同权重融合进当前位置的表示。'
          ),
        ],
      },
      {
        heading: '归一化对象',
        body: 'Softmax 在每一行上执行，对当前 Query 可见的候选 Key 位置归一化；因果注意力中未来位置被 Mask 屏蔽，不参与归一化。',
        blocks: [
          table(
            ['维度', 'Attention', '生成采样'],
            [
              ['归一化对象', '当前 Query 可见的 Key 位置', '整个词表的候选 Token'],
              ['归一化维度', 'Key / Sequence 维度', 'Vocabulary 维度'],
              ['结果用途', '对 Value 加权聚合的权重', '下一个 Token 的采样概率'],
            ],
            '同一个 Softmax，在两个位置沿完全不同的维度归一化。',
            1
          ),
          image(
            MEDIA('attention-mask.svg'),
            'Causal Attention Matrix：右上角被 Mask 屏蔽，每行只对可见位置做 Softmax',
            '图：Causal Mask 下每行只对可见的 Key 位置归一化。点击查看 CS329Z 课件。',
            CS329Z_SLIDES
          ),
          links(
            ['softmax', 'scaled-dot-product-attention', 'causal-mask', 'query-key-value'],
            '继续理解这些概念'
          ),
        ],
      },
      {
        heading: 'Intelligent UI · 动态演示',
        body: '拖动参数观察打分缩放与 Softmax 权重分布的变化：除以 √d_k 可以抑制高分差导致的过度尖锐。',
        blocks: [
          lab(
            'attention-scaling',
            'Attention 权重随缩放因子变化',
            '固定 Query 与 5 个 Key 的点积，拖动 d_k 观察缩放后的注意力权重。'
          ),
          callout(
            'tip',
            '动手试试',
            '把 d_k 从 64 调到 1：缩放因子变大，分布会迅速变尖，这也是大 Head Dimension 需要除以 √d_k 的原因。'
          ),
        ],
      },
      {
        heading: '直观算例',
        body: '取 q=[1,1]、k₁=[2,0]、k₂=[0,1]，d_k=2，经过缩放、Softmax 与加权求和得到输出。',
        blocks: [
          formula(
            's_1=\\frac{2}{\\sqrt2}\\approx1.414,\\quad s_2=\\frac{1}{\\sqrt2}\\approx0.707',
            '第一步：点积后除以 √d_k。'
          ),
          table(
            ['候选', '点积 q·k', '缩放后分数', 'Softmax 权重', 'Value'],
            [
              ['k₁', '2', '1.414', '0.670', '[10, 0]'],
              ['k₂', '1', '0.707', '0.330', '[0, 20]'],
            ],
            '第二步：逐行 Softmax；第三步：o = 0.670·v₁ + 0.330·v₂ ≈ [6.70, 6.60]。'
          ),
          formula(
            'o=a_1v_1+a_2v_2\\approx[6.70,\\;6.60]',
            '加权求和：输出向量融合了两个位置的信息。'
          ),
        ],
      },
      {
        heading: '可运行代码',
        body: '下面是一个不依赖任何库的 JavaScript Notebook 单元格，点击运行即可得到 Attention 权重与输出。',
        blocks: [
          notebook(
            'javascript',
            `const q = [1, 1];
const keys = [[2, 0], [0, 1]];
const values = [[10, 0], [0, 20]];
const dk = q.length;

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const scale = Math.sqrt(dk);
const scores = keys.map((k) => dot(q, k) / scale);
const max = Math.max(...scores);
const exps = scores.map((s) => Math.exp(s - max));
const sum = exps.reduce((a, b) => a + b, 0);
const weights = exps.map((e) => e / sum);

const output = values[0].map((_, dim) =>
  weights.reduce((s, w, i) => s + w * values[i][dim], 0)
);

console.log('scores =', scores.map((x) => x.toFixed(3)));
console.log('weights =', weights.map((x) => x.toFixed(3)));
console.log('output =', output.map((x) => x.toFixed(2)));`,
            'Scaled Dot-Product Attention · JavaScript',
            '单头、两个 Key 的最小实现；可直接运行。'
          ),
          notebook(
            'python',
            `import math

def softmax(xs):
    m = max(xs)
    exps = [math.exp(x - m) for x in xs]
    s = sum(exps)
    return [e / s for e in exps]

q = [1, 1]
keys = [[2, 0], [0, 1]]
values = [[10, 0], [0, 20]]
dk = len(q)

scores = [sum(a * b for a, b in zip(q, k)) / math.sqrt(dk) for k in keys]
weights = softmax(scores)
out = [sum(w * v[d] for w, v in zip(weights, values)) for d in range(len(values[0]))]

print("weights:", [round(w, 3) for w in weights])
print("output:", [round(x, 2) for x in out])`,
            'Scaled Dot-Product Attention · Python',
            'Python 单元格会在浏览器内按需加载 Pyodide；离线时仍可运行 JavaScript 单元格。'
          ),
        ],
      },
      {
        heading: '视频与延伸',
        body: '先看可视化建立直觉，再看课程录像与代码实现。',
        blocks: [
          youtube(
            'wjZofJX0v4M',
            'Attention in transformers, visually explained',
            '3Blue1Brown',
            'https://www.youtube.com/watch?v=wjZofJX0v4M',
            '用动画解释 Q、K、V、注意力矩阵与多头注意力。'
          ),
          youtube(
            'kCc8FmEb1nY',
            "Let's build GPT: from scratch, in code, spelled out",
            'Andrej Karpathy',
            'https://www.youtube.com/watch?v=kCc8FmEb1nY',
            '从零手写 Causal Self-Attention 与 GPT。'
          ),
          youtube(
            'lVynu4bo1rY',
            'Stanford CS336 · Lecture 03 — Architectures & Hyperparameters',
            'Stanford Online',
            CS336_VIDEO,
            '课程官方录像：Attention、Softmax、RoPE、KV Cache。'
          ),
          callout(
            'warning',
            '常见误区',
            'Attention 权重不是“解释性”的唯一来源；它表示信息聚合权重，不等于模型决策理由。'
          ),
          links(
            ['self-attention', 'multi-head-attention', 'transformer', 'kv-cache'],
            '相关词条'
          ),
        ],
      },
    ],
    [
      localRes(
        'attn-local-cs336',
        'CS336 · L03 · Attention 中的 Softmax',
        'ev-cs336-attn-softmax',
        'CS336 · L03',
        'Query 与 Key 点积 → Softmax 权重 → 对 Value 加权求和。'
      ),
      localRes(
        'attn-local-scale',
        'CS336 · L03 · 为什么除以 √d_k',
        'ev-cs336-attn-scale',
        'CS336 · L03',
        'Head Dimension 过大时分数波动变大，Softmax 过于尖锐。'
      ),
      localRes(
        'attn-local-cs329z',
        'CS329Z · L02 · Attention 的逐行 Softmax',
        'ev-cs329z-attn-row-softmax',
        'CS329Z · L02',
        'QKᵀ 缩放后逐行 Softmax，再乘以 V 聚合上下文。'
      ),
      localRes(
        'attn-local-role',
        'CS329Z · L02 · Attention 的作用',
        'ev-cs329z-attention-role',
        'CS329Z · L02',
        'Attention 学习如何融合其他位置的信息。'
      ),
      baseResources.attentionPaper,
      baseResources.nanogpt,
      baseResources.sdpaDocs,
      baseResources.cs336Pdf,
      baseResources.cs336Video,
      baseResources.cs329zVideo,
    ]
  ),

  makeConcept(
    'softmax',
    'Softmax',
    ['Softmax 归一化', 'softmax 函数', '归一化指数函数'],
    'foundation',
    '∑',
    '把一组实数分数转换成总和为 1 的正权重；每个输出由所有候选项的相对分差决定。',
    [
      {
        heading: '定义',
        body: 'Softmax 对每个分数取指数后除以全部指数之和，输出均为正且总和为 1。给整组 logits 加同一常数不改变结果，数值实现中通常先减去最大值以防溢出。',
        blocks: [
          formula(
            '\\operatorname{softmax}(z_i)=\\frac{e^{z_i}}{\\sum_{j=1}^{V} e^{z_j}}',
            '把任意实数向量 z 映射为概率分布；指数放大了候选项之间的相对差异。'
          ),
          formula(
            '\\operatorname{softmax}(z)=\\operatorname{softmax}(z-\\max_j z_j)',
            '数值稳定实现：先减去最大值，结果不变，但避免指数溢出。'
          ),
          callout(
            'warning',
            '数值稳定',
            '直接对很大的 logit 做指数运算可能溢出；减最大值是工程实现的标准做法。'
          ),
          notebook(
            'javascript',
            `function softmax(zs) {
  const max = Math.max(...zs);
  const exps = zs.map((z) => Math.exp(z - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

const logits = [2, 1, 0];
const probs = softmax(logits);
console.log('logits =', logits);
console.log('probs  =', probs.map((p) => p.toFixed(3)));
console.log('sum    =', probs.reduce((a, b) => a + b, 0).toFixed(6));`,
            '数值稳定 Softmax · JavaScript',
            '运行后观察概率总和恒为 1。'
          ),
        ],
      },
      {
        heading: '在 Transformer 中的位置',
        body: 'Attention 中沿 Key / Sequence 维度对每个 Query 的候选位置归一化，得到对 Value 的聚合权重；LM Output 中沿 Vocabulary 维度对候选 Token 归一化，得到下一个 Token 的概率分布。',
        blocks: [
          table(
            ['使用位置', 'Softmax 沿哪个维度执行？', '意义'],
            [
              ['Attention', 'Key / Sequence Dimension', '决定如何分配信息汇总权重'],
              ['LM Output', 'Vocabulary Dimension', '决定下一个 Token 的概率'],
            ],
            'CS336 总结的 Transformer 中 Softmax 的两个主要位置。',
            1
          ),
          image(
            MEDIA('softmax-temperature.svg'),
            '不同温度 T 下 Softmax 概率曲线：T 越小越尖锐，T 越大越平坦',
            '图：温度缩放后的 Softmax 曲线。点击查看 CS329Z 课件。',
            CS329Z_SLIDES
          ),
          links(['attention', 'logits', 'temperature-sampling', 'language-model'], '相关词条'),
        ],
      },
      {
        heading: '与温度的关系',
        body: '生成采样可在 Softmax 前把 logits 除以温度 T：T 越小分布越尖锐，T 越大分布越平坦；T = 1 时退化为标准 Softmax。',
        blocks: [
          formula(
            'p_i(T)=\\frac{e^{z_i/T}}{\\sum_j e^{z_j/T}}',
            '温度采样：T 只缩放 logits，不改变候选集合。'
          ),
          lab(
            'softmax-temperature',
            'Softmax 概率随温度变化',
            '拖动温度 T，观察 [2, 1, 0] 三个 logits 的概率柱状图与函数曲线。'
          ),
          youtube(
            'lVynu4bo1rY',
            'Stanford CS336 · Lecture 03 — Architectures & Hyperparameters',
            'Stanford Online',
            CS336_VIDEO,
            '官方课程录像：Softmax 的位置、数值稳定性与训练不稳定。'
          ),
          links(['temperature-sampling', 'cross-entropy-loss', 'decoding-strategy'], '继续探索'),
        ],
      },
    ],
    [
      localRes(
        'softmax-local-def',
        'CS336 · L03 · Softmax 的定义与性质',
        'ev-cs336-softmax-def',
        'CS336 · L03',
        '任意实数向量 → 正数且总和为 1 的向量。'
      ),
      localRes(
        'softmax-local-overflow',
        'CS336 · L03 · 为什么 Softmax 会导致训练不稳定',
        'ev-cs336-softmax-overflow',
        'CS336 · L03',
        '过大 logit 指数溢出，过小 logit 下溢为 0。'
      ),
      localRes(
        'softmax-local-lm',
        'CS329Z · L02 · Logits 与词表 Softmax',
        'ev-cs329z-lm-softmax',
        'CS329Z · L02',
        '把词表 logits 转为 0–1 之间、总和为 1 的概率分布。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs329zSlides,
      baseResources.cs336Video,
      webRes(
        'softmax-wiki',
        'Softmax function · Wikipedia',
        'https://en.wikipedia.org/wiki/Softmax_function',
        'Wikipedia',
        '定义、性质、梯度与数值稳定实现。'
      ),
    ]
  ),

  makeConcept(
    'temperature-sampling',
    '温度采样',
    ['Temperature Sampling', 'Temperature', '温度缩放'],
    'generation',
    'T°',
    '在采样前用温度 T 缩放 logits，改变概率分布的尖锐程度，从而调节生成的随机性。',
    [
      {
        heading: '数学形式',
        body: 'p_i(T) = exp(z_i / T) / Σ_j exp(z_j / T)。温度 T 只缩放 logits，不改变候选集合本身。',
        blocks: [
          formula(
            'p_i(T)=\\frac{e^{z_i/T}}{\\sum_j e^{z_j/T}}',
            '温度采样公式：T < 1 更尖锐，T > 1 更平坦，T = 1 为标准 Softmax。'
          ),
          lab(
            'softmax-temperature',
            'Intelligent UI · 温度如何改变分布',
            '拖动温度滑杆，同时观察概率柱与 p(T) 曲线。'
          ),
          callout(
            'insight',
            '本质',
            'Temperature 不是模型的创造力参数，也不是智能程度参数；它的本质是对 logits 进行缩放。'
          ),
        ],
      },
      {
        heading: '效果',
        body: 'T < 1 时高分候选的相对优势被放大，分布更尖锐；T > 1 时不同候选的概率差异缩小，分布更平坦。',
        blocks: [
          table(
            ['温度 T', '分布形态', '生成行为'],
            [
              ['0.2', '非常尖锐', '几乎只采样最高分候选，接近贪婪'],
              ['0.7', '较尖锐', '更稳定、更保守'],
              ['1.0', '标准 Softmax', '按模型原始概率分布采样'],
              ['2.0', '平坦', '低分候选也有机会，更多样但更易跑偏'],
            ],
            '固定 logits [2, 1, 0] 时不同温度的效果。',
            1
          ),
          notebook(
            'javascript',
            `const logits = [2, 1, 0];
const T = 0.7;

const scaled = logits.map((z) => z / T);
const max = Math.max(...scaled);
const exps = scaled.map((z) => Math.exp(z - max));
const sum = exps.reduce((a, b) => a + b, 0);
const probs = exps.map((e) => e / sum);

const entropy = -probs.reduce((s, p) => s + p * Math.log(p), 0);
console.log('T =', T);
console.log('probs =', probs.map((p) => p.toFixed(3)));
console.log('entropy =', entropy.toFixed(3), 'nats');`,
            '温度采样与熵 · JavaScript',
            '试着把 T 改成 0.2、1.0、2.0，比较熵的变化。'
          ),
          youtube(
            'Vr1NzH8bT44',
            'Stanford CS329Z · Lecture 02 — LLMs for Builders',
            'Stanford Engineering AI Agents',
            CS329Z_VIDEO,
            '官方录像：Temperature、Top-k、Top-p 与解码策略。'
          ),
          links(
            ['softmax', 'logits', 'decoding-strategy', 'top-k-sampling', 'autoregressive-generation'],
            '相关词条'
          ),
        ],
      },
      {
        heading: '与 Top-k / Top-p 的关系',
        body: '温度采样常与 Top-k、Top-p 等截断策略配合：先缩放并归一化，再限制候选集合，最后在剩余候选中采样。',
        blocks: [
          table(
            ['策略', '做法', '作用'],
            [
              ['Temperature', '缩放 logits 后再 Softmax', '改变整体分布的尖锐程度'],
              ['Top-k', '只保留概率最高的 k 个候选', '截断长尾'],
              ['Top-p', '保留累计概率达到阈值的最小集合', '动态候选集合大小'],
            ],
            '三者可以组合使用，例如 T=0.7 + Top-p=0.9。',
            1
          ),
          notebook(
            'javascript',
            `const probs = [0.50, 0.25, 0.15, 0.07, 0.03];
const k = 3;
const p = 0.85;

const topK = probs.slice(0, k);
let acc = 0;
const topP = [];
for (const prob of probs) {
  topP.push(prob);
  acc += prob;
  if (acc >= p) break;
}
console.log('Top-k 候选 =', topK);
console.log('Top-p 候选 =', topP, '累计 =', acc.toFixed(2));`,
            'Top-k 与 Top-p 截断 · JavaScript',
            '观察两种截断策略保留的候选集合差异。'
          ),
          callout(
            'tip',
            '实践建议',
            '想要稳定输出先降 T；想要多样性可适度升 T 并用 Top-p 截断长尾。'
          ),
        ],
      },
    ],
    [
      localRes(
        'temp-local-formula',
        'CS329Z · L02 · Temperature 的数学原理',
        'ev-cs329z-temperature-formula',
        'CS329Z · L02',
        'pᵢ(T) = exp(zᵢ / T) / ∑ⱼ exp(zⱼ / T)。'
      ),
      localRes(
        'temp-local-shape',
        'CS329Z · L02 · Temperature 对分布的影响',
        'ev-cs329z-temperature-shape',
        'CS329Z · L02',
        '低温更尖锐，高温更平坦。'
      ),
      localRes(
        'temp-local-next',
        'CS329Z · L02 · 自回归生成与解码策略',
        'ev-cs329z-next-token',
        'CS329Z · L02',
        '模型输出概率分布，Decoding Strategy 决定选择哪个 Token。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
      baseResources.cs336Pdf,
    ]
  ),

  makeConcept(
    'logits',
    'Logits',
    ['Logits 分数', '未归一化分数', '原始分数'],
    'foundation',
    'z',
    '模型最后一层输出的未归一化实数分数；经过 Softmax 后才变成概率分布。',
    [
      {
        heading: '是什么',
        body: '模型为词表中的每个 Token 输出一个原始分数，可以是任意实数，可能为正也可能为负，因此不能直接当作概率。',
        blocks: [
          formula(
            'z=\\text{LMHead}(h)\\in\\mathbb{R}^{V}',
            '语言模型为词表 V 中的每个 Token 输出一个 logit。'
          ),
          table(
            ['候选 Token', 'Logit z', 'Softmax 概率'],
            [
              ['Paris', '8.0', '0.90'],
              ['Lyon', '4.0', '0.04'],
              ['London', '3.5', '0.03'],
              ['Others', '1.0', '0.03'],
            ],
            '概率为教学示例；logit 之间的差值决定概率比例。'
          ),
          links(['softmax', 'language-model', 'temperature-sampling', 'cross-entropy-loss'], '相关词条'),
        ],
      },
      {
        heading: '在生成中的位置',
        body: '每一步生成，模型输出长度为词表大小的 logits 向量，再经 Softmax 转为概率，由解码策略选择下一个 Token。',
        blocks: [
          image(
            MEDIA('transformer-architecture.svg'),
            'Transformer 输出 logits，经 Softmax 得到下一个 Token 的概率',
            '图：从输入 Token 到 Logits 与 Softmax 的完整路径。',
            CS336_PDF
          ),
          callout(
            'tip',
            '数值直觉',
            '给所有 logits 同时加常数不会改变 Softmax 结果；只有相对差值重要。'
          ),
        ],
      },
    ],
    [
      localRes(
        'logits-local-cs329z',
        'CS329Z · L02 · Logits 与语言模型',
        'ev-cs329z-logits',
        'CS329Z · L02',
        '模型为词表中的每个 Token 输出一个分数。'
      ),
      localRes(
        'logits-local-softmax',
        'CS329Z · L02 · Logits 与词表 Softmax',
        'ev-cs329z-lm-softmax',
        'CS329Z · L02',
        'Softmax 把 logits 转为概率分布。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
    ]
  ),

  makeConcept(
    'query-key-value',
    'Query / Key / Value',
    ['QKV', 'Query Key Value', '查询 键 值'],
    'attention',
    'QKV',
    '将同一个输入 X 通过三组可训练矩阵线性变换得到的三个向量：Query 提出需求，Key 提供匹配特征，Value 提供被聚合的信息。',
    [
      {
        heading: '三组投影',
        body: 'Q、K、V 不是三个独立模型，也不是 Tokenizer 的直接输出；它们来自同一个输入张量 X 的三组线性变换。',
        blocks: [
          formula(
            'Q=XW_Q,\\qquad K=XW_K,\\qquad V=XW_V',
            '三组可训练投影矩阵把同一输入 X 映射为 Query、Key、Value。'
          ),
          table(
            ['对象', '直觉解释', '数学作用'],
            [
              ['Query', '我当前需要什么信息？', '与 Key 进行点积'],
              ['Key', '我有哪些可供匹配的特征？', '被 Query 匹配'],
              ['Value', '如果我被关注，提供什么信息？', '被加权汇总'],
            ],
            '语义解释只是类比，不是模型内部真的存在人类语义变量。'
          ),
          links(['attention', 'scaled-dot-product-attention', 'multi-head-attention'], '相关词条'),
        ],
      },
      {
        heading: '一次线性变换',
        body: '输入 X 的最后一维通常被拆成多个 Head，每个 Head 独立计算 Q、K、V，再拼接回输出。',
        blocks: [
          notebook(
            'javascript',
            `const X = [
  [1, 0, 1, 0],
  [0, 1, 0, 1],
  [1, 1, 0, 0],
];
const Wq = [
  [1, 0],
  [0, 1],
  [1, 1],
  [0, 0],
];
const matmul = (A, B) =>
  A.map((row) =>
    B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0))
  );
console.log('Q =', matmul(X, Wq));`,
            '输入 X 投影为 Q · JavaScript',
            '一个 3×4 输入与 4×2 权重矩阵的线性变换。'
          ),
          image(
            MEDIA('attention-qkv.svg'),
            'Q、K、V 投影与 Attention 计算流程',
            '图：Q、K、V 在 Attention 中的位置。',
            ATTENTION_PAPER
          ),
        ],
      },
    ],
    [
      localRes(
        'qkv-local-linear',
        'CS336 · L03 · Q、K、V 的计算',
        'ev-cs336-qkv-linear',
        'CS336 · L03',
        'Q、K、V 是将同一个输入 X 通过三组矩阵变换得到。'
      ),
      localRes(
        'qkv-local-proj',
        'CS336 · L03 · 三组可训练矩阵',
        'ev-cs336-qkv-projection',
        'CS336 · L03',
        'Q = XW_Q、K = XW_K、V = XW_V。'
      ),
      baseResources.cs336Pdf,
      baseResources.nanogpt,
      baseResources.attentionPaper,
    ]
  ),

  makeConcept(
    'scaled-dot-product-attention',
    '缩放点积注意力',
    ['Scaled Dot-Product Attention', 'SDPA', '缩放点积'],
    'attention',
    'SDPA',
    'Attention 的标准形式：QKᵀ 除以 √d_k，加 Mask 后逐行 Softmax，再对 V 加权求和。',
    [
      {
        heading: '核心公式',
        body: '点积衡量 Query 与 Key 的匹配程度；除以 √d_k 控制方差，Mask 控制可见范围，Softmax 把分数变成权重。',
        blocks: [
          formula(
            '\\operatorname{Attention}(Q,K,V)=\\operatorname{softmax}\\!\\left(\\frac{QK^{\\mathsf T}}{\\sqrt{d_k}}+M\\right)V',
            '缩放点积注意力的完整公式。'
          ),
          callout(
            'warning',
            '为什么除以 √d_k',
            'Head Dimension 很大时，点积方差变大，Softmax 容易过于尖锐、梯度变小；除以 √d_k 让分数保持在合适尺度。'
          ),
          lab(
            'attention-scaling',
            '缩放因子如何影响权重',
            '拖动 d_k 观察 Softmax 权重变化。'
          ),
          links(['attention', 'query-key-value', 'causal-mask', 'softmax'], '相关词条'),
        ],
      },
      {
        heading: '实现',
        body: '实际框架会把缩放、掩码与 Softmax 融合进高效 kernel（如 FlashAttention）。',
        blocks: [
          notebook(
            'javascript',
            `function sdpa(Q, K, V) {
  const dk = Q[0].length;
  const scale = Math.sqrt(dk);
  return Q.map((q) => {
    const scores = K.map((k) =>
      q.reduce((s, x, i) => s + x * k[i], 0) / scale
    );
    const m = Math.max(...scores);
    const exps = scores.map((s) => Math.exp(s - m));
    const sum = exps.reduce((a, b) => a + b, 0);
    const w = exps.map((e) => e / sum);
    return V[0].map((_, dim) => w.reduce((s, wi, i) => s + wi * V[i][dim], 0));
  });
}
console.log(sdpa([[1, 1]], [[2, 0], [0, 1]], [[10, 0], [0, 20]]));`,
            '单头 SDPA · JavaScript',
            '输入一个 Query 与两个 Key/Value，输出加权聚合结果。'
          ),
        ],
      },
    ],
    [
      localRes(
        'sdpa-local-softmax',
        'CS336 · L03 · Attention 中的 Softmax',
        'ev-cs336-attn-softmax',
        'CS336 · L03',
        '点积 → Softmax → 对 Value 加权求和。'
      ),
      localRes(
        'sdpa-local-scale',
        'CS336 · L03 · 为什么除以 √d_k',
        'ev-cs336-attn-scale',
        'CS336 · L03',
        'Head Dimension 与分数波动范围。'
      ),
      localRes(
        'sdpa-local-row',
        'CS329Z · L02 · Attention 的逐行 Softmax',
        'ev-cs329z-attn-row-softmax',
        'CS329Z · L02',
        'QKᵀ 缩放后逐行 Softmax，再乘以 V。'
      ),
      baseResources.sdpaDocs,
      baseResources.attentionPaper,
      baseResources.cs336Pdf,
    ]
  ),

  makeConcept(
    'self-attention',
    'Self-Attention',
    ['自注意力', 'Self Attention'],
    'attention',
    'SA',
    'Query、Key、Value 都来自同一段输入序列的 Attention，让序列中的每个位置吸收其他位置的信息。',
    [
      {
        heading: '核心特点',
        body: 'Self-Attention 中 Q、K、V 共享同一个输入 X；每个位置都可以关注同一序列中的其他位置（受 Mask 限制）。',
        blocks: [
          formula(
            '\\operatorname{SelfAttention}(X)=\\operatorname{Attention}(XW_Q,XW_K,XW_V)',
            'Q、K、V 均来自同一输入 X。'
          ),
          table(
            ['类型', 'Q 来源', 'K/V 来源', '典型场景'],
            [
              ['Self-Attention', '当前序列', '当前序列', 'Transformer 编码器 / 解码器'],
              ['Cross-Attention', '解码器', '编码器', '机器翻译、多模态融合'],
            ],
            'Self-Attention 与 Cross-Attention 的区别。'
          ),
          links(['attention', 'multi-head-attention', 'causal-mask', 'transformer'], '相关词条'),
        ],
      },
      {
        heading: '在 Transformer 中',
        body: 'Decoder-only 模型使用带因果掩码的 Self-Attention，保证每个 Token 只能看到自己和之前的位置。',
        blocks: [
          image(
            MEDIA('attention-mask.svg'),
            '因果 Self-Attention 的可见范围',
            '图：右上角被 Mask，避免看到未来 Token。',
            CS329Z_SLIDES
          ),
          youtube(
            'wjZofJX0v4M',
            'Attention in transformers, visually explained',
            '3Blue1Brown',
            'https://www.youtube.com/watch?v=wjZofJX0v4M',
            '可视化理解 Self-Attention 与多头注意力。'
          ),
        ],
      },
    ],
    [
      localRes(
        'self-local-role',
        'CS329Z · L02 · Attention 的作用',
        'ev-cs329z-attention-role',
        'CS329Z · L02',
        'Attention 学习把其他位置的信息融合进当前位置。'
      ),
      localRes(
        'self-local-causal',
        'CS329Z · L02 · Causal Attention Matrix',
        'ev-cs329z-causal-mask',
        'CS329Z · L02',
        '每行只能访问当前及之前的位置。'
      ),
      baseResources.attentionPaper,
      baseResources.cs336Pdf,
    ]
  ),

  makeConcept(
    'multi-head-attention',
    '多头注意力',
    ['Multi-Head Attention', 'MHA', '多头'],
    'attention',
    'MHA',
    '把 Q、K、V 拆成多个 Head 并行计算 Attention，再拼接投影，让模型同时关注不同子空间与关系。',
    [
      {
        heading: '为什么要多头',
        body: '每个 Head 使用较低维度的 Q、K、V，在不同表示子空间中计算注意力；最后把各 Head 输出拼接并做输出投影。',
        blocks: [
          formula(
            '\\operatorname{MultiHead}(Q,K,V)=\\operatorname{Concat}(\\operatorname{head}_1,\\dots,\\operatorname{head}_h)W_O',
            'h 个 Head 并行计算后拼接，再通过 W_O 投影回模型维度。'
          ),
          formula(
            '\\operatorname{head}_i=\\operatorname{Attention}(QW_Q^i,KW_K^i,VW_V^i)',
            '每个 Head 有独立的投影矩阵。'
          ),
          table(
            ['概念', 'Head 数', 'KV 头数', '特点'],
            [
              ['MHA', 'h', 'h', '每个 Query Head 有独立 KV'],
              ['MQA', 'h', '1', 'KV 共享，显存更省'],
              ['GQA', 'h', 'g (1 < g < h)', '分组共享 KV，折中'],
            ],
            '现代大模型常见的注意力变体。'
          ),
          links(['attention', 'self-attention', 'kv-cache', 'transformer'], '相关词条'),
        ],
      },
      {
        heading: '形状变化',
        body: '输入 [B, S, d_model] 拆成 [B, h, S, d_head]，每个 Head 独立做 Attention，再拼回 [B, S, d_model]。',
        blocks: [
          notebook(
            'javascript',
            `const B = 2, S = 4, dModel = 8, heads = 2;
const dHead = dModel / heads;
console.log({ B, S, dModel, heads, dHead });
console.log('reshape ->', [B, S, heads, dHead]);
console.log('transpose ->', [B, heads, S, dHead]);
console.log('attention per head ->', [B, heads, S, dHead]);`,
            '多头张量形状 · JavaScript',
            '把 d_model 拆成 heads × d_head。'
          ),
        ],
      },
    ],
    [
      localRes(
        'mha-local-qkv',
        'CS336 · L03 · 拆分 Attention Head',
        'ev-cs336-qkv-projection',
        'CS336 · L03',
        'Q、K、V 通过可训练矩阵投影后再拆分为多个 Head。'
      ),
      localRes(
        'mha-local-attn',
        'CS336 · L03 · Attention 中的 Softmax',
        'ev-cs336-attn-softmax',
        'CS336 · L03',
        '每个 Head 内独立做 Softmax 与加权求和。'
      ),
      baseResources.cs336Pdf,
      baseResources.nanogpt,
      baseResources.attentionPaper,
    ]
  ),

  makeConcept(
    'causal-mask',
    '因果掩码',
    ['Causal Mask', 'Attention Mask', '因果注意力掩码'],
    'attention',
    'M',
    '在自回归 Attention 中屏蔽未来位置，使每个 Token 只能关注自己和之前的 Token。',
    [
      {
        heading: '作用',
        body: 'Decoder-only 模型生成第 t 个 Token 时不能看到未来 Token；Causal Mask 把未来位置的分数设为 -∞，Softmax 后权重为 0。',
        blocks: [
          formula(
            'M_{ij}=\\begin{cases}0,& j\\le i\\\\-\\infty,& j>i\\end{cases}',
            '下三角可见，右上角被 Mask 屏蔽。'
          ),
          image(
            MEDIA('attention-mask.svg'),
            '4×4 Causal Attention Matrix：每行只对可见位置做 Softmax',
            '图：右上角被 Mask 屏蔽，每行归一化范围不同。',
            CS329Z_SLIDES
          ),
          table(
            ['Query', '可见 Key', '被屏蔽位置'],
            [
              ['Q1', 'K1', 'K2, K3, K4'],
              ['Q2', 'K1, K2', 'K3, K4'],
              ['Q3', 'K1, K2, K3', 'K4'],
              ['Q4', 'K1, K2, K3, K4', '无'],
            ],
            'Causal Attention Matrix 的可见范围。'
          ),
          links(['self-attention', 'scaled-dot-product-attention', 'autoregressive-generation'], '相关词条'),
        ],
      },
      {
        heading: '实现细节',
        body: 'Mask 在 Softmax 之前加入分数；实现时常用一个上三角为 -∞ 的矩阵，或直接调用框架的 is_causal 参数。',
        blocks: [
          notebook(
            'javascript',
            `const scores = [
  [2.0, 1.0, 0.5],
  [1.5, 2.5, 0.2],
  [0.3, 1.2, 2.2],
];
const masked = scores.map((row, i) =>
  row.map((v, j) => (j > i ? -Infinity : v))
);
const softmax = (row) => {
  const m = Math.max(...row);
  const exps = row.map((v) => (v === -Infinity ? 0 : Math.exp(v - m)));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
};
console.log(masked.map(softmax).map((r) => r.map((x) => x.toFixed(2))));`,
            'Causal Mask + 逐行 Softmax · JavaScript',
            '运行后观察每行右侧权重为 0。'
          ),
        ],
      },
    ],
    [
      localRes(
        'causal-local-mask',
        'CS329Z · L02 · Causal Attention Matrix',
        'ev-cs329z-causal-mask',
        'CS329Z · L02',
        '右上角被 Mask 屏蔽，实际权重对可见分数做 Softmax。'
      ),
      localRes(
        'causal-local-mask-cs336',
        'CS336 · L03 · Attention Mask',
        'ev-cs336-attn-mask',
        'CS336 · L03',
        'M 是 Attention Mask。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs336Pdf,
    ]
  ),

  makeConcept(
    'transformer',
    'Transformer',
    ['Transformer 架构', 'Transformer Block', 'Decoder-only'],
    'architecture',
    'TR',
    '由 Tokenizer、Embedding、重复的 Attention + FFN Block（含残差与归一化）与输出头组成的序列建模架构。',
    [
      {
        heading: '整体结构',
        body: '现代 GPT/LLaMA 类自回归语言模型主要采用 Decoder-only 结构：输入 Token ID → Embedding → L 个 Transformer Block → Final Norm → LM Head → Logits → Softmax。',
        blocks: [
          image(
            MEDIA('transformer-architecture.svg'),
            'Decoder-only Transformer 整体结构：从 Token 到 Logits',
            '图：Tokenizer → Embedding → Transformer Block ×L → LM Head → Logits → Softmax。',
            CS336_PDF
          ),
          table(
            ['组件', '作用', '对应词条'],
            [
              ['Tokenizer / Embedding', '文本 → Token ID → 向量', 'tokenization / embedding'],
              ['Attention', '跨位置信息聚合', 'attention / self-attention'],
              ['FFN', '逐 Token 非线性特征变换', 'feed-forward-network'],
              ['Residual + Norm', '稳定深层训练', 'residual-connection / layer-normalization'],
              ['RoPE', '注入位置信息', 'positional-encoding'],
              ['LM Head + Softmax', '输出下一个 Token 概率', 'logits / softmax'],
            ],
            '一个 Transformer Block 的主要组成。'
          ),
          links(
            ['attention', 'feed-forward-network', 'residual-connection', 'layer-normalization', 'positional-encoding'],
            '拆解 Transformer Block'
          ),
        ],
      },
      {
        heading: '一次 Block 计算',
        body: 'Pre-Norm 结构中，每个子层先归一化再进入 Attention 或 FFN，最后通过残差连接加回主干。',
        blocks: [
          formula(
            'x\\leftarrow x+\\operatorname{Attention}(\\operatorname{Norm}(x))',
            'Attention 子层：Pre-Norm + 残差连接。'
          ),
          formula(
            'x\\leftarrow x+\\operatorname{FFN}(\\operatorname{Norm}(x))',
            'FFN 子层：逐 Token 变换 + 残差连接。'
          ),
          notebook(
            'javascript',
            `// 简化的 Pre-Norm Transformer Block 伪代码（数值演示）
const norm = (x) => {
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  const varr = x.reduce((s, v) => s + (v - mean) ** 2, 0) / x.length;
  return x.map((v) => (v - mean) / Math.sqrt(varr + 1e-5));
};
const residual = (x, f) => x.map((v, i) => v + f(x)[i]);
const x = [1, 2, 3, 4];
const attnOut = residual(x, (v) => v.map((t) => t * 0.5));
const blockOut = residual(attnOut, (v) => norm(v).map((t) => t * 2));
console.log('after attention:', attnOut);
console.log('after FFN:', blockOut.map((v) => v.toFixed(3)));`,
            'Pre-Norm Block 伪代码 · JavaScript',
            '演示归一化与残差如何叠加。'
          ),
          callout(
            'insight',
            '现代演进',
            'Pre-Norm、RMSNorm、SwiGLU、RoPE、GQA 已成为现代 LLM 的常见组合。'
          ),
        ],
      },
      {
        heading: '视频与课程',
        body: '课程录像从架构、训练稳定性与推理成本三个角度解释现代 Transformer 的设计取舍。',
        blocks: [
          youtube(
            'lVynu4bo1rY',
            'Stanford CS336 · Lecture 03 — Architectures & Hyperparameters',
            'Stanford Online',
            CS336_VIDEO,
            '现代 LLM 架构设计与训练稳定性。'
          ),
          youtube(
            'kCc8FmEb1nY',
            "Let's build GPT: from scratch, in code, spelled out",
            'Andrej Karpathy',
            'https://www.youtube.com/watch?v=kCc8FmEb1nY',
            '从零实现 GPT。'
          ),
        ],
      },
    ],
    [
      localRes(
        'transformer-local-overview',
        'CS336 · L03 · Transformer 的整体结构',
        'ev-cs336-transformer-decoder',
        'CS336 · L03',
        '现代 GPT/LLaMA 类模型主要采用 Decoder-only 结构。'
      ),
      localRes(
        'transformer-local-residual',
        'CS336 · L03 · Residual Connection',
        'ev-cs336-residual-formula',
        'CS336 · L03',
        'y = x + F(x)：学习增量而不是重建整个表示。'
      ),
      localRes(
        'transformer-local-layernorm',
        'CS336 · L03 · LayerNorm',
        'ev-cs336-layernorm-scope',
        'CS336 · L03',
        '对每个 Token 的 Hidden Dimension 独立归一化。'
      ),
      localRes(
        'transformer-local-ffn',
        'CS336 · L03 · Attention 与 FFN 的分工',
        'ev-cs336-ffn-routing',
        'CS336 · L03',
        'Attention 负责跨位置路由，FFN 负责特征非线性变换。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
      baseResources.cs336Assignment,
      baseResources.nanogpt,
      baseResources.attentionPaper,
    ]
  ),

  makeConcept(
    'feed-forward-network',
    '前馈网络 FFN',
    ['Feed-Forward Network', 'FFN', 'SwiGLU'],
    'architecture',
    'FFN',
    'Transformer Block 中逐 Token 独立执行的非线性变换子层，通常由两层线性映射与激活函数组成。',
    [
      {
        heading: '作用',
        body: 'Attention 负责跨位置的信息路由，FFN 负责对每个 Token 的向量做非线性特征变换；两者分工协作。',
        blocks: [
          formula(
            '\\operatorname{FFN}(x)=\\operatorname{Act}(xW_1)W_2',
            '两层线性变换 + 非线性激活；现代模型常用 SwiGLU 门控变体。'
          ),
          formula(
            '\\operatorname{SwiGLU}(x)=\\operatorname{SiLU}(xW_g)\\odot(xW_u)W_d',
            'SwiGLU：门控分支与上投影分支逐元素相乘后再下投影。'
          ),
          table(
            ['激活函数', '形式', '特点'],
            [
              ['ReLU', 'max(0, x)', '简单、稀疏'],
              ['GELU', 'x·Φ(x)', '平滑，Transformer 早期常用'],
              ['SiLU / Swish', 'x·sigmoid(x)', '平滑非单调'],
              ['SwiGLU', 'SiLU(xW_g) ⊙ xW_u', '现代 LLM 常见'],
            ],
            'FFN 激活函数的演进。'
          ),
          links(['transformer', 'attention', 'layer-normalization'], '相关词条'),
        ],
      },
      {
        heading: '参数量',
        body: 'FFN 通常比 Attention 拥有更多参数；SwiGLU 通过 2/3 的中间维度保持与标准 4d FFN 相近的参数量。',
        blocks: [
          table(
            ['结构', '中间维度', '参数量级'],
            [
              ['标准 FFN', '4d', '2 × 4d² = 8d²'],
              ['SwiGLU', '(2/3)·4d ≈ 8d/3', '3 × (8d/3) × d = 8d²'],
            ],
            'SwiGLU 用三个矩阵，因此中间维度乘以 2/3。'
          ),
        ],
      },
    ],
    [
      localRes(
        'ffn-local-role',
        'CS336 · L03 · Attention 与 FFN 的分工',
        'ev-cs336-ffn-role',
        'CS336 · L03',
        'FFN 独立地对每个 Token 的向量做非线性特征变换。'
      ),
      localRes(
        'ffn-local-routing',
        'CS336 · L03 · 信息路由与特征变换',
        'ev-cs336-ffn-routing',
        'CS336 · L03',
        'Attention 解决跨位置信息路由，FFN 解决特征非线性变换。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
      baseResources.nanogpt,
    ]
  ),

  makeConcept(
    'residual-connection',
    '残差连接',
    ['Residual Connection', 'Residual', '残差'],
    'architecture',
    '+',
    '把子层输出加回输入：y = x + F(x)，让深层网络学习增量而不是每层重建整个表示。',
    [
      {
        heading: '公式',
        body: '每层不再必须重新构建整个表示，而是在原有表示基础上学习一个增量。',
        blocks: [
          formula('y=x+F(x)', '残差连接：恒等路径让梯度更容易回传。'),
          image(
            MEDIA('transformer-architecture.svg'),
            'Transformer Block 中的残差连接与归一化',
            '图：每个子层输出通过 Add 加回主干。',
            CS336_PDF
          ),
          callout(
            'insight',
            '为什么有用',
            '恒等路径让信息和梯度可以直接穿过很多层，缓解深层网络训练困难。'
          ),
          links(['transformer', 'layer-normalization', 'feed-forward-network'], '相关词条'),
        ],
      },
      {
        heading: '与归一化的位置',
        body: 'Post-Norm 把 Norm 放在残差相加之后；Pre-Norm 放在子层之前。现代 LLM 多采用 Pre-Norm 或其变体。',
        blocks: [
          table(
            ['结构', '公式', '特点'],
            [
              ['Post-Norm', 'Norm(x + F(x))', '原版 Transformer'],
              ['Pre-Norm', 'x + F(Norm(x))', '深层训练更稳定'],
              ['Double Norm', 'x + F(Norm(x)) 后再 Norm', '进一步稳定'],
            ],
            '残差与归一化的组合方式。'
          ),
          links(['layer-normalization'], '相关词条'),
        ],
      },
    ],
    [
      localRes(
        'residual-local-formula',
        'CS336 · L03 · Residual Connection',
        'ev-cs336-residual-formula',
        'CS336 · L03',
        '每层在原有表示基础上学习一个增量。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
    ]
  ),

  makeConcept(
    'layer-normalization',
    '层归一化',
    ['LayerNorm', 'Layer Normalization', 'RMSNorm'],
    'architecture',
    'LN',
    '对每个 Token 的 Hidden Dimension 独立做归一化，再用可学习的缩放与偏移恢复表达能力。',
    [
      {
        heading: '数学形式',
        body: '计算该 Token 向量在 Hidden Dimension 上的均值与方差，标准化后乘以 γ 加 β。',
        blocks: [
          formula(
            '\\operatorname{LayerNorm}(x)=\\gamma\\odot\\frac{x-\\mu}{\\sqrt{\\sigma^2+\\epsilon}}+\\beta',
            'μ、σ² 只在每个 Token 的 Hidden Dimension 上统计。'
          ),
          formula(
            '\\operatorname{RMSNorm}(x)=\\gamma\\odot\\frac{x}{\\sqrt{\\frac{1}{d}\\sum_i x_i^2+\\epsilon}}',
            'RMSNorm 去掉均值中心化与 β，计算更省。'
          ),
          callout(
            'tip',
            '范围',
            'LayerNorm 独立处理每个 Token 位置，不把 Batch 或整篇文章的 Token 混在一起求平均。'
          ),
          links(['transformer', 'residual-connection', 'feed-forward-network'], '相关词条'),
        ],
      },
      {
        heading: 'LayerNorm vs RMSNorm',
        body: 'RMSNorm 只做均方根缩放，现代大模型常用它替代 LayerNorm 以减少计算并保持稳定。',
        blocks: [
          table(
            ['方法', '中心化', '可学习参数', '现代使用'],
            [
              ['LayerNorm', '减均值', 'γ、β', '原版 Transformer'],
              ['RMSNorm', '不减均值', 'γ', 'LLaMA / Qwen 等'],
            ],
            '两种归一化的对比。'
          ),
        ],
      },
    ],
    [
      localRes(
        'ln-local-scope',
        'CS336 · L03 · LayerNorm 的数学本质',
        'ev-cs336-layernorm-scope',
        'CS336 · L03',
        '对每个 Token 位置的 Hidden Dimension 独立归一化。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
    ]
  ),

  makeConcept(
    'positional-encoding',
    '位置编码与 RoPE',
    ['Positional Encoding', 'RoPE', '旋转位置编码'],
    'foundation',
    'RoPE',
    '给没有顺序意识的 Attention 注入位置信息；RoPE 通过旋转 Query 与 Key 向量编码相对位置。',
    [
      {
        heading: '为什么需要位置',
        body: 'Self-Attention 本身对输入排列具有置换等变性，重新排列输入向量，输出也会相应重新排列，缺少独立的绝对和相对位置标记。',
        blocks: [
          table(
            ['方法', '如何表示位置？'],
            [
              ['Sinusoidal Positional Encoding', '在 Token Embedding 上加固定的正弦、余弦位置向量'],
              ['Learned Absolute Embedding', '为每个绝对位置学习一组参数'],
              ['Relative Position Bias', '在 Attention Score 中加入与位置差有关的偏置'],
              ['RoPE', '根据位置旋转 Query 和 Key 向量'],
            ],
            '四种常见位置表示方法。'
          ),
          callout(
            'insight',
            'RoPE 的关键性质',
            '旋转后的内积只依赖相对位置差 (j - i)，因此能自然表达相对距离。'
          ),
          links(['transformer', 'self-attention', 'query-key-value'], '相关词条'),
        ],
      },
      {
        heading: 'RoPE 公式',
        body: '把 Query 在位置 i 旋转，把 Key 在位置 j 旋转，二者内积只与相对位置差有关。',
        blocks: [
          formula(
            "q_i'=R(i\\theta)q,\\qquad k_j'=R(j\\theta)k",
            '用旋转矩阵把位置编码进 Query 与 Key。'
          ),
          formula(
            "(q_i')^{\\mathsf T}k_j'=q^{\\mathsf T}R((j-i)\\theta)k",
            '旋转矩阵的正交性质使内积只依赖相对位置 j - i。'
          ),
          image(
            MEDIA('transformer-architecture.svg'),
            'RoPE 在 Transformer Block 中位于 Q/K 投影之后、Attention 之前',
            '图：RoPE 通常作用在 Q、K 上。',
            CS336_PDF
          ),
          notebook(
            'javascript',
            `// 2D 旋转演示：位置 0..4，角度 theta
const theta = Math.PI / 4;
const rotate = (v, pos) => {
  const a = pos * theta;
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
};
const q = [1, 0];
const k = [1, 0];
for (let i = 0; i < 4; i++) {
  const qi = rotate(q, i);
  const kj = rotate(k, i + 1);
  const dot = qi[0] * kj[0] + qi[1] * kj[1];
  console.log('pos', i, '->', i + 1, 'dot =', dot.toFixed(3));
}`,
            'RoPE 相对位置内积 · JavaScript',
            '固定相对距离 1 时，内积保持不变。'
          ),
        ],
      },
    ],
    [
      localRes(
        'rope-local-position',
        'CS336 · L03 · Transformer 的位置问题',
        'ev-cs336-rope-position',
        'CS336 · L03',
        '无位置编码的 Self-Attention 缺少顺序标记。'
      ),
      localRes(
        'rope-local-def',
        'CS336 · L03 · RoPE 定义',
        'ev-cs336-rope-def',
        'CS336 · L03',
        'RoPE：根据位置旋转 Query 和 Key 向量。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
    ]
  ),

  makeConcept(
    'kv-cache',
    'KV Cache',
    ['KV 缓存', 'Key Value Cache', 'KV-Cache'],
    'architecture',
    'KV',
    '自回归 Decode 时缓存历史 Token 的 Key 与 Value，避免每次重新计算整个前缀，用存储换计算。',
    [
      {
        heading: '为什么只缓存 KV',
        body: '未来的 Token 需要查询历史 Token 提供的 Key 和 Value；历史 Query 已经完成了当时的信息汇总任务，不需要反复读取。',
        blocks: [
          formula(
            'o_t=\\operatorname{softmax}\\!\\left(\\frac{q_tK_{1:t}^{\\mathsf T}}{\\sqrt{d_k}}\\right)V_{1:t}',
            'Decode 时只需计算当前 Query 与历史 K/V 的 Attention。'
          ),
          image(
            MEDIA('attention-qkv.svg'),
            'Decode 阶段复用历史 Key 与 Value',
            '图：Attention 计算中历史 K/V 可被缓存复用。',
            CS336_PDF
          ),
          callout(
            'insight',
            '资源交换',
            'KV Cache 用存储资源换取计算资源，与 Activation Checkpointing 方向相反。'
          ),
          links(['attention', 'transformer', 'autoregressive-generation', 'multi-head-attention'], '相关词条'),
        ],
      },
      {
        heading: '显存估算',
        body: 'KV Cache 显存与层数、KV Head 数、Head 维度、序列长度和精度成正比。',
        blocks: [
          formula(
            'M_{KV}=2\\times L\\times H_{kv}\\times d_h\\times S\\times \\text{bytes}',
            '2 表示 K 与 V；GQA/MQA 通过减少 H_kv 降低显存。'
          ),
          table(
            ['变体', 'KV Head 数', 'KV Cache 相对大小'],
            [
              ['MHA', 'h', '1×'],
              ['GQA', 'g', 'g / h'],
              ['MQA', '1', '1 / h'],
            ],
            '减少 KV Head 数可以显著降低推理显存。'
          ),
          notebook(
            'javascript',
            `const layers = 32, kvHeads = 8, headDim = 128, seq = 4096, bytes = 2;
const kvBytes = 2 * layers * kvHeads * headDim * seq * bytes;
console.log('KV Cache =', (kvBytes / 1024 ** 3).toFixed(2), 'GiB');`,
            'KV Cache 显存估算 · JavaScript',
            '示例配置：32 层、8 个 KV Head、Head 维度 128、序列 4096、FP16。'
          ),
        ],
      },
    ],
    [
      localRes(
        'kv-local-tradeoff',
        'CS336 · L03 · KV Cache 的本质',
        'ev-cs336-kv-cache-tradeoff',
        'CS336 · L03',
        'KV Cache 用存储资源换取计算资源。'
      ),
      localRes(
        'kv-local-cs329z',
        'CS329Z · L02 · KV Cache 与 Attention',
        'ev-cs329z-kv-cache',
        'CS329Z · L02',
        '新 Token 的 Query 与历史 Keys 匹配，并使用历史 Values。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
      baseResources.cs329zSlides,
      baseResources.nanogpt,
    ]
  ),

  makeConcept(
    'tokenization',
    'Tokenization',
    ['分词', 'Tokenizer', 'Token 切分'],
    'foundation',
    'Tk',
    '把原始文本切分为词表中的一个 Token，并映射为 Token ID；是语言模型处理文本的第一步。',
    [
      {
        heading: '在流程中的位置',
        body: '输入文本先经 Tokenizer 切成 Token，再映射为 Token ID；每个 Token ID 从 Embedding Table 中取出一行。',
        blocks: [
          image(
            MEDIA('transformer-architecture.svg'),
            'Tokenizer 位于 Transformer 输入的最前端',
            '图：文本 → Tokenizer → Token IDs → Embedding。',
            CS336_PDF
          ),
          table(
            ['步骤', '输入', '输出'],
            [
              ['Tokenize', '原始文本', 'Token 序列'],
              ['Encode', 'Token 序列', 'Token IDs [B, S]'],
              ['Embedding', 'Token IDs', '向量 [B, S, d_model]'],
            ],
            '文本进入模型前的三步。'
          ),
          callout(
            'tip',
            '词表大小',
            '词表越大，序列越短但 Embedding 与输出层参数越多；多语言模型通常需要更大的词表。'
          ),
          links(['embedding', 'language-model', 'transformer'], '相关词条'),
        ],
      },
      {
        heading: '切分示例',
        body: '不同 Tokenizer 的切分结果可能不同；下面的示例展示简单空格切分与 ID 映射。',
        blocks: [
          notebook(
            'javascript',
            `const vocab = new Map([
  ['The', 101], [' capital', 202], [' of', 303],
  [' France', 404], [' is', 505],
]);
const text = 'The capital of France is';
const tokens = text.match(/\\s?\\w+|\\s+\\W+/g) ?? [];
console.log('tokens =', tokens);
console.log('ids =', tokens.map((t) => vocab.get(t) ?? '<unk>'));`,
            'Tokenizer 最小示例 · JavaScript',
            '演示文本切分与词表映射。'
          ),
        ],
      },
    ],
    [
      localRes(
        'token-local-embedding',
        'CS336 · L03 · Token ID 与 Embedding Table',
        'ev-cs336-token-embedding',
        'CS336 · L03',
        '每个 Token ID 从 Embedding Table 中取出一行。'
      ),
      localRes(
        'token-local-lm',
        'CS329Z · L02 · 语言模型与词表',
        'ev-cs329z-logits',
        'CS329Z · L02',
        '模型为词表中的每个 Token 输出一个分数。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
    ]
  ),

  makeConcept(
    'embedding',
    'Embedding',
    ['词嵌入', 'Embedding Table', 'Token Embedding'],
    'foundation',
    'E',
    '把离散 Token ID 映射为连续向量的可学习查找表；同一个 Token 在不同上下文中会经 Transformer 层演化出不同表示。',
    [
      {
        heading: '查找与演化',
        body: '每个 Token ID 从 Embedding Table 中取出一行；这些向量会随着 Transformer 层不断计算而改变，经过 Attention 和 FFN 后包含上下文信息。',
        blocks: [
          formula(
            'X=\\operatorname{Embedding}[\\text{token\\_ids}]\\in\\mathbb{R}^{B\\times S\\times d_{model}}',
            'Token ID 经查表得到初始向量序列。'
          ),
          callout(
            'insight',
            '静态 vs 上下文表示',
            '同一 Token 的基础 Embedding 相同，但在不同语境中经过多层计算后会产生不同的上下文表示。'
          ),
          image(
            MEDIA('transformer-architecture.svg'),
            'Embedding Table 位于 Tokenizer 之后、Transformer Block 之前',
            '图：Token ID 查表得到初始向量。',
            CS336_PDF
          ),
          links(['tokenization', 'positional-encoding', 'transformer', 'attention'], '相关词条'),
        ],
      },
      {
        heading: '形状示例',
        body: 'Embedding Table 的形状是 [vocab_size, d_model]；输入 [B, S] 的 Token IDs 查表后得到 [B, S, d_model]。',
        blocks: [
          notebook(
            'javascript',
            `const vocabSize = 100, dModel = 8;
const E = Array.from({ length: vocabSize }, (_, i) =>
  Array.from({ length: dModel }, (_, j) => ((i + 1) * (j + 1)) % 7 / 7)
);
const tokenIds = [[12, 38], [19, 57]];
const X = tokenIds.map((row) => row.map((id) => E[id]));
console.log('X shape =', [X.length, X[0].length, X[0][0].length]);
console.log('token 12 vector =', E[12].map((v) => v.toFixed(2)));`,
            'Embedding 查表 · JavaScript',
            '用 100×8 的示例表演示形状变化。'
          ),
        ],
      },
    ],
    [
      localRes(
        'embedding-local-token',
        'CS336 · L03 · Token ID 与 Embedding Table',
        'ev-cs336-token-embedding',
        'CS336 · L03',
        '每个 Token ID 从 Embedding Table 中取出一行。'
      ),
      localRes(
        'embedding-local-context',
        'CS336 · L03 · 上下文表示',
        'ev-cs336-embedding-context',
        'CS336 · L03',
        '经过若干 Attention 和 FFN 之后，表示会包含上下文信息。'
      ),
      baseResources.cs336Pdf,
      baseResources.cs336Video,
    ]
  ),

  makeConcept(
    'language-model',
    '语言模型',
    ['Language Model', 'LM', 'LLM'],
    'generation',
    'LM',
    '为词表中的每个 Token 输出分数并经 Softmax 转为概率分布的模型；自回归语言模型逐步预测下一个 Token。',
    [
      {
        heading: '从文本到概率',
        body: '模型进行一系列矩阵计算，最终为词表 Vocabulary 中的每一个 Token 输出一个分数（Logits），经 Softmax 得到概率分布。',
        blocks: [
          formula(
            'P(x_1,\\dots,x_n)=\\prod_{t=1}^{n}P(x_t\\mid x_{<t})',
            '自回归语言模型的链式分解。'
          ),
          table(
            ['阶段', '做什么', '输出'],
            [
              ['Tokenize', '文本 → Token ID', '[B, S]'],
              ['Forward', 'Embedding → Transformer → LM Head', 'Logits [B, S, V]'],
              ['Softmax', '归一化为概率', 'Probability [B, S, V]'],
              ['Decoding', '选择下一个 Token', 'Next Token'],
            ],
            '语言模型一次前向传播的主要阶段。'
          ),
          links(['logits', 'softmax', 'autoregressive-generation', 'decoding-strategy'], '相关词条'),
        ],
      },
      {
        heading: '训练目标',
        body: '预训练通常最小化真实下一个 Token 的负对数似然，即交叉熵损失；困惑度是损失的指数形式。',
        blocks: [
          formula(
            'L=-\\frac{1}{T}\\sum_{t=1}^{T}\\log p_\\theta(x_t\\mid x_{<t})',
            '语言建模的交叉熵损失。'
          ),
          notebook(
            'javascript',
            `const p = 0.5; // 模型给正确 Token 的概率
const loss = -Math.log(p);
const ppl = Math.exp(loss);
console.log('loss =', loss.toFixed(3));
console.log('perplexity =', ppl.toFixed(2));`,
            '交叉熵与困惑度 · JavaScript',
            '当正确 Token 概率为 50% 时，损失约 0.693，困惑度 2.00。'
          ),
          youtube(
            'Vr1NzH8bT44',
            'Stanford CS329Z · Lecture 02 — LLMs for Builders',
            'Stanford Engineering AI Agents',
            CS329Z_VIDEO,
            '官方录像：语言模型的概率特性与训练。'
          ),
        ],
      },
    ],
    [
      localRes(
        'lm-local-logits',
        'CS329Z · L02 · 语言模型与 Logits',
        'ev-cs329z-logits',
        'CS329Z · L02',
        '模型为词表中的每个 Token 输出一个分数。'
      ),
      localRes(
        'lm-local-next',
        'CS329Z · L02 · 自回归生成与解码策略',
        'ev-cs329z-next-token',
        'CS329Z · L02',
        '模型输出概率分布，解码策略决定选择哪个 Token。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
      baseResources.cs336Pdf,
    ]
  ),

  makeConcept(
    'autoregressive-generation',
    '自回归生成',
    ['Autoregressive Generation', '自回归', 'AR'],
    'generation',
    'AR',
    '每一步把新选中的 Token 追加到序列末尾，作为下一步输入，逐步生成完整序列。',
    [
      {
        heading: '生成循环',
        body: '选择完毕之后，被选中的 Token 会被追加到原有序列，成为下一步计算的输入；这就是自回归生成。',
        blocks: [
          formula(
            'x_{t+1}\\sim P(\\cdot\\mid x_{1:t}),\\qquad x_{1:t+1}=[x_{1:t};x_{t+1}]',
            '每一步采样一个 Token 并追加到前缀。'
          ),
          image(
            MEDIA('transformer-architecture.svg'),
            '自回归生成：每一步预测下一个 Token 并追加到输入',
            '图：Transformer 逐步生成 Token。',
            CS336_PDF
          ),
          table(
            ['Step', '输入前缀', '输出 Token'],
            [
              ['1', 'The capital of France is', 'Paris'],
              ['2', 'The capital of France is Paris', '.'],
              ['3', 'The capital of France is Paris.', 'EOS'],
            ],
            '逐步生成示例（教学数据）。'
          ),
          links(['language-model', 'decoding-strategy', 'kv-cache', 'causal-mask'], '相关词条'),
        ],
      },
      {
        heading: '与 KV Cache 的关系',
        body: '历史 Token 的 K、V 会被缓存，下一步只需计算新 Token 的 Query 与历史 K/V 的 Attention。',
        blocks: [
          callout(
            'insight',
            '为什么需要 KV Cache',
            '自回归生成每一步都依赖历史 Token；缓存历史 K/V 避免重复计算整个前缀。'
          ),
          notebook(
            'javascript',
            `// 模拟 4 步自回归：每步追加一个 token
let tokens = ['The', ' capital'];
for (let step = 1; step <= 3; step++) {
  const next = ['of', ' France', ' is'][step - 1];
  tokens = [...tokens, next];
  console.log('step', step, '->', tokens.join(''));
}`,
            '自回归追加循环 · JavaScript',
            '演示前缀如何逐步增长。'
          ),
        ],
      },
    ],
    [
      localRes(
        'ar-local-cs329z',
        'CS329Z · L02 · Autoregressive Generation',
        'ev-cs329z-autoregressive',
        'CS329Z · L02',
        '选中的 Token 会被追加到原有序列，成为下一步输入。'
      ),
      localRes(
        'ar-local-next',
        'CS329Z · L02 · 自回归生成与解码策略',
        'ev-cs329z-next-token',
        'CS329Z · L02',
        '每一步从概率分布中选择下一个 Token。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
    ]
  ),

  makeConcept(
    'decoding-strategy',
    '解码策略',
    ['Decoding Strategy', '解码', '采样策略'],
    'generation',
    'DS',
    '模型输出概率分布后，决定如何选择下一个 Token 的策略：Greedy、Sampling、Temperature、Top-k、Top-p 等。',
    [
      {
        heading: '常见策略',
        body: '模型输出的是下一步所有可能 Token 的概率分布，Decoding Strategy 决定最终从这个分布中选择哪个 Token。',
        blocks: [
          table(
            ['策略', '做法', '特点'],
            [
              ['Greedy', '选概率最高的 Token', '稳定但可能局部最优'],
              ['Sampling', '按概率分布随机抽取', '多样、可复现性低'],
              ['Temperature', '缩放 logits 改变尖锐度', '控制随机性'],
              ['Top-k', '只保留概率最高的 k 个', '截断长尾'],
              ['Top-p', '保留累计概率达到阈值的最小集合', '动态候选集合'],
            ],
            '同一模型权重下，不同解码策略会产生不同行为。'
          ),
          formula(
            'x_{t+1}=\\arg\\max_i p_i',
            'Greedy Decoding：每一步选概率最高的 Token。'
          ),
          callout(
            'tip',
            '采样',
            'Sampling 不一定选择概率最高的 Token，而是根据概率分布进行随机抽取。'
          ),
          links(['temperature-sampling', 'top-k-sampling', 'autoregressive-generation', 'softmax'], '相关词条'),
        ],
      },
      {
        heading: '组合使用',
        body: 'Temperature、Top-k 和 Top-p 都是用于控制生成行为的常见参数，可以组合使用。',
        blocks: [
          notebook(
            'javascript',
            `const logits = [2.0, 1.0, 0.5, 0.0, -0.5];
const T = 0.8, k = 3;
const scaled = logits.map((z) => z / T);
const max = Math.max(...scaled);
const exps = scaled.map((z) => Math.exp(z - max));
const sum = exps.reduce((a, b) => a + b, 0);
const probs = exps.map((e) => e / sum);
const candidates = probs
  .map((p, i) => ({ token: i, p }))
  .sort((a, b) => b.p - a.p)
  .slice(0, k);
const total = candidates.reduce((s, c) => s + c.p, 0);
console.log('top-k candidates =', candidates.map((c) => ({
  token: c.token,
  p: (c.p / total).toFixed(3),
})));`,
            'Temperature + Top-k 组合 · JavaScript',
            '先温度缩放，再保留 top-k 并重新归一化。'
          ),
        ],
      },
    ],
    [
      localRes(
        'decoding-local-next',
        'CS329Z · L02 · 自回归生成与解码策略',
        'ev-cs329z-next-token',
        'CS329Z · L02',
        '模型输出概率分布，解码策略决定选择哪个 Token。'
      ),
      localRes(
        'decoding-local-sampling',
        'CS329Z · L02 · Sampling',
        'ev-cs329z-sampling',
        'CS329Z · L02',
        '按概率分布随机抽取，而不是总选最高分。'
      ),
      localRes(
        'decoding-local-params',
        'CS329Z · L02 · 解码参数',
        'ev-cs329z-decoding-params',
        'CS329Z · L02',
        'Temperature、Top-k、Top-p 是常见控制参数。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
    ]
  ),

  makeConcept(
    'top-k-sampling',
    'Top-k 采样',
    ['Top-k', 'Top-k Sampling', 'Top-k 截断'],
    'generation',
    'k',
    '只保留概率最高的 k 个候选 Token，在重新归一化后采样；用于截断长尾、降低低概率噪声。',
    [
      {
        heading: '定义',
        body: 'Top-k 采样把词表按概率排序，只保留前 k 个候选，再在剩余候选上重新归一化并采样。',
        blocks: [
          formula(
            'S_k=\\operatorname{TopK}(p,\\,k),\\qquad p_i^{\\prime}=\\frac{p_i}{\\sum_{j\\in S_k}p_j}\\;(i\\in S_k)',
            'Top-k 截断后重新归一化。'
          ),
          table(
            ['k', '候选集合', '效果'],
            [
              ['1', '最高分 Token', '退化为 Greedy'],
              ['40', '前 40 个 Token', '常用默认值，截断长尾'],
              ['V', '整个词表', '不截断'],
            ],
            'k 越小越保守，k 越大越多样。'
          ),
          links(['temperature-sampling', 'decoding-strategy', 'softmax'], '相关词条'),
        ],
      },
      {
        heading: '与 Top-p 的对比',
        body: 'Top-k 使用固定候选数，Top-p 使用累计概率阈值；两者可以组合使用。',
        blocks: [
          table(
            ['维度', 'Top-k', 'Top-p（核采样）'],
            [
              ['候选数量', '固定 k', '动态变化'],
              ['依据', '概率排名', '累计概率阈值'],
              ['优点', '简单、可控', '适应分布形状'],
            ],
            'Top-k 与 Top-p 的核心差异。'
          ),
          notebook(
            'javascript',
            `const probs = [0.5, 0.25, 0.15, 0.07, 0.03];
const k = 3;
const topK = probs.slice(0, k);
const sum = topK.reduce((a, b) => a + b, 0);
console.log('renormalized =', topK.map((p) => (p / sum).toFixed(3)));`,
            'Top-k 重新归一化 · JavaScript',
            '保留前 3 个候选并重新归一化。'
          ),
        ],
      },
    ],
    [
      localRes(
        'topk-local-params',
        'CS329Z · L02 · 解码参数',
        'ev-cs329z-decoding-params',
        'CS329Z · L02',
        'Top-k 只允许从概率最高的 k 个候选 Token 中采样。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
    ]
  ),

  makeConcept(
    'cross-entropy-loss',
    '交叉熵损失',
    ['Cross-Entropy Loss', '交叉熵', 'Negative Log Likelihood'],
    'training',
    'CE',
    '衡量模型给真实下一个 Token 的概率分布与真实分布之间的差异；语言模型预训练的标准目标。',
    [
      {
        heading: '公式',
        body: '对于真实 Token，交叉熵损失等于其预测概率的负对数；整段文本取平均。',
        blocks: [
          formula(
            'L=-\\log p_{\\text{correct}}',
            '单个 Token 的交叉熵损失（真实分布为 one-hot）。'
          ),
          table(
            ['正确 Token 概率', 'Cross-Entropy Loss', 'Perplexity'],
            [
              ['50%', '0.693', '2.00'],
              ['90%', '0.105', '1.11'],
              ['10%', '2.303', '10.00'],
            ],
            '概率越高，损失越小；Perplexity = e^L。'
          ),
          callout(
            'tip',
            '与 Softmax 的关系',
            '语言模型输出 logits，经 Softmax 得到概率，再用交叉熵计算损失；两者常被融合为 LogSoftmax + NLL。'
          ),
          links(['softmax', 'logits', 'language-model'], '相关词条'),
        ],
      },
      {
        heading: 'Perplexity',
        body: '对于一整段文本，Perplexity 反映模型对真实 Token 序列的平均预测困惑程度；它不是模型对同一道问题多次作答的一致性。',
        blocks: [
          formula('\\text{PPL}=e^{L}', '困惑度是交叉熵损失的指数。'),
          notebook(
            'javascript',
            `const pCorrect = 0.5;
const loss = -Math.log(pCorrect);
const ppl = Math.exp(loss);
console.log('loss =', loss.toFixed(3));
console.log('ppl =', ppl.toFixed(2));`,
            '交叉熵与 Perplexity · JavaScript',
            '观察正确 Token 概率与损失、困惑度的关系。'
          ),
          youtube(
            'Vr1NzH8bT44',
            'Stanford CS329Z · Lecture 02 — LLMs for Builders',
            'Stanford Engineering AI Agents',
            CS329Z_VIDEO,
            '官方录像：Pre-training、Cross-Entropy Loss 与 Perplexity。'
          ),
        ],
      },
    ],
    [
      localRes(
        'ce-local-cs329z',
        'CS329Z · L02 · Cross-Entropy Loss 与 Perplexity',
        'ev-cs329z-cross-entropy',
        'CS329Z · L02',
        'Perplexity 反映模型对真实 Token 序列的平均预测困惑程度。'
      ),
      baseResources.cs329zSlides,
      baseResources.cs329zVideo,
      baseResources.cs336Pdf,
    ]
  ),
];
