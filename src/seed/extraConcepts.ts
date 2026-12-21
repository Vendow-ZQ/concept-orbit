// 扩展种子概念：来自本地 doc/notes 的真实笔记（LLM 架构、训练对齐、数值精度、硬件与系统）。
import type { Concept, ConceptGroup, ConceptResource, WikiBlock, WikiDoc, WikiSection } from '../contracts';

const SEED_TIME = '2026-12-21T00:00:00.000Z';

const formula = (latex: string, caption?: string): WikiBlock => ({ kind: 'formula', latex, caption });
const callout = (variant: 'insight' | 'tip' | 'warning', title: string, text: string): WikiBlock => ({
  kind: 'callout',
  variant,
  title,
  text,
});
const table = (headers: string[], rows: string[][], caption?: string): WikiBlock => ({
  kind: 'table',
  headers,
  rows,
  caption,
});
const links = (conceptIds: string[], title?: string): WikiBlock => ({
  kind: 'conceptLinks',
  conceptIds,
  title,
});
const web = (id: string, title: string, href: string, meta: string, description?: string): ConceptResource => ({
  id,
  kind: 'web',
  title,
  href,
  meta,
  description,
});
const note = (id: string, title: string, evidenceId: string, meta: string, description?: string): ConceptResource => ({
  id,
  kind: 'local',
  title,
  evidenceId,
  meta,
  description,
});

function make(
  id: string,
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

const noteRes = (id: string, title: string, meta = '本地笔记') =>
  note(`res-note-${id}`, `笔记 · ${title}`, `ev-note-${id}`, meta, '来自本地 AI 计算知识库的原子笔记。');

export const extraConcepts: Concept[] = [
  make(
    'rms-norm',
    'RMSNorm',
    ['Root Mean Square Layer Normalization', '均方根归一化'],
    'architecture',
    'R',
    '按隐藏特征的均方根调整数值尺度、不做均值中心化的归一化方法，计算比 LayerNorm 更省。',
    [
      {
        heading: '公式与直觉',
        body: 'RMSNorm 只除以均方根并乘以可学习的缩放系数 γ，不减均值；它控制激活尺度，让深层网络训练更稳定。',
        blocks: [
          formula(
            '\\operatorname{RMSNorm}(x)=\\gamma\\frac{x}{\\sqrt{\\frac1d\\sum_i x_i^2+\\epsilon}}',
            'RMSNorm：忽略 ε 且 γ 全为 1 时，输出只保留方向与相对大小。'
          ),
          callout('tip', '与 LayerNorm 的区别', 'LayerNorm 先减均值再除以标准差；RMSNorm 省掉均值中心化，实践中效果接近而更高效。'),
          links(['layer-normalization', 'transformer', 'residual-connection'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('rms-norm', 'RMSNorm'),
      web('res-rmsnorm-paper', 'Root Mean Square Layer Normalization（arXiv:1910.07467）', 'https://arxiv.org/abs/1910.07467', 'arXiv · Zhang & Sennrich 2019', '提出 RMSNorm 的原始论文。'),
    ]
  ),
  make(
    'swiglu',
    'SwiGLU',
    ['Swish-Gated Linear Unit', '门控 FFN'],
    'architecture',
    'S',
    '用 SiLU 门控分支与内容分支逐元素相乘的 FFN 变体，让特征变换随输入动态调节。',
    [
      {
        heading: '计算过程',
        body: '输入分别投影成 gate 分支与 up 分支，gate 经 SiLU 后与 up 逐元素相乘，再经 down 投影回隐藏维度。',
        blocks: [
          formula(
            'g=\\operatorname{SiLU}(xW_{gate}),\\quad u=xW_{up},\\quad \\operatorname{FFN}(x)=(g\\odot u)W_{down}',
            'SwiGLU：⊙ 为逐元素乘法，gate 调节内容分支的每个特征。'
          ),
          callout('insight', '为什么用门控', '门控系数由网络根据输入计算，可以抑制、放大或翻转特征符号，表达能力比单路 FFN 更强。'),
          links(['feed-forward-network', 'activation-functions', 'transformer'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('swiglu', 'SwiGLU'),
      web('res-swiglu-paper', 'GLU Variants Improve Transformer（arXiv:2002.05202）', 'https://arxiv.org/abs/2002.05202', 'arXiv · Shazeer 2020', '系统比较 SwiGLU 等门控 FFN 变体。'),
    ]
  ),
  make(
    'activation-functions',
    '激活函数',
    ['Activation Functions', 'ReLU / GELU / SiLU'],
    'architecture',
    'σ',
    '为神经网络引入非线性的逐元素函数：ReLU 简单截断，GELU 与 SiLU 提供平滑门控。',
    [
      {
        heading: '三种常见选择',
        body: 'ReLU 把负值截断为 0；GELU 用标准正态累积分布平滑门控；SiLU 等于输入乘以 Sigmoid。',
        blocks: [
          table(
            ['激活函数', '形式', '特点'],
            [
              ['ReLU', 'max(0, x)', '简单高效，负半轴梯度为 0'],
              ['GELU', 'x · Φ(x)', '平滑门控，Transformer 常用'],
              ['SiLU / Swish', 'x · σ(x)', '平滑非单调，SwiGLU 的门控分支'],
            ],
            '三者都为网络提供非线性；平滑激活通常更利于深层训练。'
          ),
          formula('\\operatorname{SiLU}(x)=x\\cdot\\sigma(x)=\\frac{x}{1+e^{-x}}', 'SiLU（Swish）定义。'),
          links(['swiglu', 'feed-forward-network', 'transformer'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('activation', '激活函数'),
      web('res-gelu-paper', 'Gaussian Error Linear Units（GELU，arXiv:1606.08415）', 'https://arxiv.org/abs/1606.08415', 'arXiv · Hendrycks & Gimpel 2016', 'GELU 原始论文。'),
    ]
  ),
  make(
    'bpe',
    'BPE',
    ['Byte Pair Encoding', '字节对编码'],
    'foundation',
    'B',
    '从字符或字节出发反复合并最高频相邻符号对的子词分词算法，在词表大小与序列长度之间取平衡。',
    [
      {
        heading: '算法过程',
        body: '初始词表是单个字符或字节；统计语料中相邻符号对的频率，合并最高频的一对并加入词表，重复直到达到目标词表大小。',
        blocks: [
          callout('insight', '为什么需要子词', '整词词表太大且遇到未登录词失效；单字符序列又太长。BPE 用子词兼顾覆盖率与序列长度。'),
          links(['tokenization', 'embedding', 'language-model'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('bpe', 'BPE'),
      web('res-bpe-paper', 'Neural Machine Translation of Rare Words with Subword Units（arXiv:1508.07909）', 'https://arxiv.org/abs/1508.07909', 'arXiv · Sennrich et al. 2015', '将 BPE 引入神经机器翻译的经典论文。'),
    ]
  ),
  make(
    'parameters-and-activations',
    '参数与激活',
    ['Parameters & Activations', '权重与激活'],
    'foundation',
    'θ',
    '权重是训练后固定的参数，激活是前向计算中随输入产生的中间张量，梯度只在训练阶段出现。',
    [
      {
        heading: '三者如何区分',
        body: '模型参数存在显存中并参与优化器更新；激活占用随批量与序列长度增长，训练时还要保存用于反向传播。',
        blocks: [
          table(
            ['对象', '何时产生', '是否被优化'],
            [
              ['权重 / 参数', '模型定义与训练更新', '是'],
              ['激活', '每次前向计算', '否，但训练时需保存'],
              ['梯度', '反向传播', '否，用于更新参数'],
            ],
            '训练显存 ≈ 参数 + 梯度 + 优化器状态 + 激活；推理只需参数与少量激活。'
          ),
          links(['pretraining', 'training-precision', 'kv-cache'], '相关词条'),
        ],
      },
    ],
    [noteRes('parameters', '参数与激活')]
  ),
  make(
    'pretraining',
    '预训练',
    ['Pretraining', '自回归语言建模预训练'],
    'training',
    'P',
    '在海量文本上做自回归语言建模：给定前文预测下一个 Token，用交叉熵损失更新全部参数。',
    [
      {
        heading: '训练目标',
        body: '把文本切成 Token 序列，模型在每个位置输出词表分布，与真实下一个 Token 计算交叉熵，再反向传播更新参数。',
        blocks: [
          formula(
            '\\mathcal{L}(\\theta)=-\\sum_{t=1}^{T}\\log p_\\theta(x_t\\mid x_{<t})',
            '自回归预训练损失：每个位置预测下一个 Token。'
          ),
          callout('tip', '与微调的区别', '预训练学习通用语言与知识表示；SFT、RLHF 等后训练阶段再让模型对齐指令与人类偏好。'),
          links(['language-model', 'autoregressive-generation', 'cross-entropy-loss', 'perplexity'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('pretraining', '预训练'),
      web('res-gpt3-paper', 'Language Models are Few-Shot Learners（GPT-3，arXiv:2005.14165）', 'https://arxiv.org/abs/2005.14165', 'arXiv · Brown et al. 2020', '大规模自回归预训练的经典论文。'),
    ]
  ),
  make(
    'perplexity',
    '困惑度',
    ['Perplexity', 'PPL'],
    'training',
    'PPL',
    '交叉熵损失的指数，衡量模型对真实 Token 序列的平均预测困惑程度；数值越低表示预测越准。',
    [
      {
        heading: '与交叉熵的关系',
        body: 'Perplexity = e^L，其中 L 是平均每 Token 交叉熵损失；它等价于模型在每一步平均犹豫的候选数。',
        blocks: [
          formula('\\operatorname{PPL}=e^{L},\\qquad L=-\\frac1T\\sum_{t=1}^{T}\\log p_\\theta(x_t\\mid x_{<t})', 'PPL 是每 Token 平均交叉熵的指数。'),
          callout('warning', '常见误用', 'Perplexity 衡量对真实文本序列的预测，不是模型对同一问题多次回答的一致性，也不能直接比较不同分词器的词表。'),
          links(['cross-entropy-loss', 'pretraining', 'language-model'], '相关词条'),
        ],
      },
    ],
    [noteRes('perplexity', '困惑度')]
  ),
  make(
    'bradley-terry',
    'Bradley-Terry 偏好模型',
    ['Bradley-Terry', 'BT 模型'],
    'training',
    'BT',
    '把两个回答的奖励差经过 Sigmoid 映射为人类偏好其中一个的概率，是奖励模型与 DPO 的概率基础。',
    [
      {
        heading: '偏好概率',
        body: '给定同一提示的两个回答，奖励差越大，被偏好的回答胜出的概率越接近 1；训练时最大化人类标注偏好的似然。',
        blocks: [
          formula(
            'P(y_w\\succ y_l\\mid x)=\\sigma\\bigl(r(x,y_w)-r(x,y_l)\\bigr)',
            'Bradley-Terry：用奖励差建模成对偏好。'
          ),
          links(['reward-model', 'rlhf', 'language-model'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('bradley-terry', 'Bradley-Terry'),
      web('res-instructgpt', 'Training language models to follow instructions with human feedback（arXiv:2203.02155）', 'https://arxiv.org/abs/2203.02155', 'arXiv · Ouyang et al. 2022', 'InstructGPT：SFT + 奖励模型 + PPO 的 RLHF 流程。'),
    ]
  ),
  make(
    'reward-model',
    '奖励模型',
    ['Reward Model', 'RM'],
    'training',
    'RM',
    '从成对的人类排序数据中学习标量奖励，为策略优化提供可微的偏好信号。',
    [
      {
        heading: '训练与用途',
        body: '奖励模型读取提示与回答，输出一个标量分数；训练目标是让被偏好的回答得分高于被拒绝的回答。',
        blocks: [
          formula(
            '\\mathcal{L}_{RM}=-\\log\\sigma\\bigl(r_\\theta(x,y_w)-r_\\theta(x,y_l)\\bigr)',
            '奖励模型的成对排序损失，本质是 Bradley-Terry 的负对数似然。'
          ),
          callout('warning', '奖励黑客', '策略可能钻奖励模型的漏洞获得高分却偏离真实偏好，因此需要 KL 约束或定期更新奖励模型。'),
          links(['bradley-terry', 'rlhf', 'policy-gradient'], '相关词条'),
        ],
      },
    ],
    [noteRes('reward-model', '奖励模型')]
  ),
  make(
    'policy-gradient',
    '策略梯度',
    ['Policy Gradient', 'REINFORCE'],
    'training',
    'PG',
    '用采样轨迹的对数概率乘以回报来估计梯度，提高高回报生成序列被采样的概率。',
    [
      {
        heading: '优化生成策略',
        body: '把语言模型看作策略：采样一条回答得到回报，按回报方向调整每个 Token 的对数概率；实践中常用基线或优势函数降低方差。',
        blocks: [
          formula(
            '\\nabla_\\theta J(\\theta)=\\mathbb{E}_{\\tau\\sim\\pi_\\theta}\\bigl[R(\\tau)\\nabla_\\theta\\log\\pi_\\theta(\\tau)\\bigr]',
            '策略梯度的基本形式：回报越高，提升该轨迹概率的力度越大。'
          ),
          links(['rlhf', 'autoregressive-generation', 'reward-model'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('policy-gradient', '策略梯度'),
      web('res-spinningup-vpg', 'OpenAI Spinning Up · Vanilla Policy Gradient', 'https://spinningup.openai.com/en/latest/algorithms/vpg.html', 'spinningup.openai.com', '策略梯度的直观推导与实现说明。'),
    ]
  ),
  make(
    'rlhf',
    'RLHF',
    ['Reinforcement Learning from Human Feedback', '基于人类反馈的强化学习'],
    'training',
    'RL',
    '先训练奖励模型，再用强化学习优化生成策略，让模型输出更符合人类偏好。',
    [
      {
        heading: '三阶段流程',
        body: '先做监督微调，再用人类排序数据训练奖励模型，最后用 PPO 等策略优化方法在奖励信号下更新语言模型，并加 KL 约束防止偏离过远。',
        blocks: [
          table(
            ['阶段', '数据', '目标'],
            [
              ['SFT', '高质量示范回答', '学会遵循指令'],
              ['奖励模型', '成对偏好排序', '学习人类偏好打分'],
              ['RL 优化', '模型采样 + 奖励', '提升高奖励回答概率'],
            ],
            'RLHF 的核心是用人类偏好信号优化生成策略。'
          ),
          links(['reward-model', 'policy-gradient', 'bradley-terry', 'pretraining'], '相关词条'),
        ],
      },
    ],
    [noteRes('rlhf', 'RLHF')]
  ),
  make(
    'training-precision',
    '训练精度与混合精度',
    ['Mixed Precision Training', '训练精度'],
    'numerics',
    'BF',
    '训练常用 FP32 主权重配合 BF16 前向反向；推理则更激进地使用 FP16、FP8 甚至 FP4 权重。',
    [
      {
        heading: '为什么混合精度',
        body: '矩阵乘用低精度张量核心加速并节省显存，而权重更新、归约等对精度敏感的部分保留 FP32，兼顾速度与稳定性。',
        blocks: [
          table(
            ['环节', '常见精度', '原因'],
            [
              ['主权重与优化器状态', 'FP32', '累积更新需要精度'],
              ['前向 / 反向矩阵乘', 'BF16 / FP16', 'Tensor Core 高吞吐'],
              ['推理权重', 'FP16 / FP8 / FP4', '省显存与带宽'],
            ],
            '训练与推理对精度的容忍度不同。'
          ),
          links(['precision-formats', 'floating-point', 'quantization', 'pretraining'], '相关词条'),
        ],
      },
    ],
    [noteRes('training-precision', '训练精度')]
  ),
  make(
    'floating-point',
    '浮点数',
    ['Floating Point', 'IEEE 754'],
    'numerics',
    'FP',
    '用符号、指数和尾数表示实数，以相对精度换取更大的动态范围；BF16 保留了 FP32 的指数位。',
    [
      {
        heading: '三段结构',
        body: '数值 = 符号 × 尾数 × 2^指数。指数位决定动态范围，尾数位决定相对精度；位宽越小，两者越难兼得。',
        blocks: [
          formula('(-1)^s\\times(1.m)\\times 2^{e-\\text{bias}}', 'IEEE 754 规格化浮点数的组成。'),
          callout('tip', '为什么 BF16 好用', 'BF16 与 FP32 同为 8 位指数，几乎不损失动态范围，只牺牲尾数精度，训练时不容易溢出。'),
          links(['precision-formats', 'training-precision', 'quantization'], '相关词条'),
        ],
      },
    ],
    [noteRes('floating-point', '浮点数')]
  ),
  make(
    'precision-formats',
    '精度格式',
    ['FP32 / BF16 / FP16 / FP8 / FP4', '数值格式'],
    'numerics',
    'F16',
    '从 FP32 到 FP4 的不同浮点位宽：指数位决定范围，尾数位决定精度，位宽越低越省显存与带宽。',
    [
      {
        heading: '常见格式对照',
        body: 'FP32 是训练基准；BF16 与 FP16 用于混合精度；FP8 与 FP4 用于推理与量化训练，需要配合缩放。',
        blocks: [
          table(
            ['格式', '指数位', '尾数位', '典型用途'],
            [
              ['FP32', '8', '23', '主权重、归约'],
              ['BF16', '8', '7', '训练前向反向'],
              ['FP16', '5', '10', '推理与部分训练'],
              ['FP8', '4 / 5', '3 / 2', '推理加速'],
              ['FP4', '2', '1', '极致压缩与分块缩放'],
            ],
            '位宽越低成本越低，但动态范围与精度也越受限。'
          ),
          links(['floating-point', 'training-precision', 'quantization', 'block-scaling'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('precision-formats', '精度格式'),
      web('res-fp8-paper', 'FP8 Formats for Deep Learning（arXiv:2209.05433）', 'https://arxiv.org/abs/2209.05433', 'arXiv · Micikevicius et al. 2022', 'FP8 两种格式与缩放策略。'),
    ]
  ),
  make(
    'quantization',
    '量化',
    ['Quantization', 'PTQ / QAT'],
    'numerics',
    'Q',
    '用更少的位表示权重或激活来节省显存和带宽；推理只做前向、误差不累积，所以能容忍量化。',
    [
      {
        heading: 'PTQ 与 QAT',
        body: 'PTQ 在训练后量化，便宜但可能掉点，需要校准集；QAT 在训练或后训练中模拟量化误差，效果更好但成本更高。',
        blocks: [
          table(
            ['路线', '何时做', '代表', '特点'],
            [
              ['PTQ', '训练完成后', 'GPTQ / AWQ / bitsandbytes', '便宜、需校准、可能掉点'],
              ['QAT', '训练或后训练中', 'FP4 专家权重', '效果最好、成本最高'],
            ],
            '量化只省钱，不会让模型更聪明；加速只在带宽受限场景明显。'
          ),
          callout('warning', '常见误解', '4bit 实际常是 4.25–4.5 bit（要存 scale）；计算受限的 prefill 与训练收益有限。'),
          links(['precision-formats', 'training-precision', 'block-scaling', 'kv-cache', 'memory-wall'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('quantization', '量化'),
      web('res-gptq-paper', 'GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers（arXiv:2210.17323）', 'https://arxiv.org/abs/2210.17323', 'arXiv · Frantar et al. 2022', '经典训练后量化方法。'),
    ]
  ),
  make(
    'block-scaling',
    '分块缩放',
    ['Block Scaling', 'Microscaling'],
    'numerics',
    'BS',
    'FP4 只有 16 个可表示数值，分块缩放为每一小块共享高精度 scale，在极小位宽下保住动态范围。',
    [
      {
        heading: '为什么需要 scale',
        body: '极低位宽表示范围很窄，离群值会撑爆整块量化范围；把张量切成小块并各自保存 scale，可让大多数值落在有效区间内。',
        blocks: [
          formula('q_i=\\operatorname{round}\\!\\left(\\frac{x_i}{s}\\right),\\qquad s=\\frac{\\max_i |x_i|}{q_{\\max}}', '逐块量化：每块单独计算缩放系数 s。'),
          links(['quantization', 'precision-formats', 'floating-point'], '相关词条'),
        ],
      },
    ],
    [noteRes('block-scaling', '分块缩放')]
  ),
  make(
    'flops',
    'FLOPs 与算力',
    ['FLOPs / FLOPS', '浮点运算量'],
    'numerics',
    'FL',
    'FLOP 是一次浮点运算，FLOPS 是每秒浮点运算次数；模型一次前向的计算量通常按参数量与 Token 数估算。',
    [
      {
        heading: '如何估算',
        body: '一次矩阵乘法的 FLOPs 约为 2 × 参数量 × Token 数；训练还要加上反向传播，约为前向的 2 倍。',
        blocks: [
          formula('\\text{FLOPs}_{\\text{fwd}}\\approx 2\\,N\\,T', 'N 为非嵌入参数量，T 为 Token 数；训练约 6NT。'),
          callout('tip', '算力不是全部', '如果数据搬运跟不上，标称 FLOPS 再高也会被显存带宽卡住，这就是内存墙。'),
          links(['tensor-core', 'memory-wall', 'kernel-optimization', 'parameters-and-activations'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('flops', 'FLOPs'),
      web('res-flops-wiki', 'FLOPS · 浮点运算次数说明', 'https://en.wikipedia.org/wiki/FLOPS', 'Wikipedia', 'FLOPS 的定义与常见量级。'),
    ]
  ),
  make(
    'hbm',
    'HBM',
    ['High Bandwidth Memory', '高带宽显存'],
    'hardware',
    'HBM',
    '把多层 DRAM 竖着叠起来并用超宽总线换取总带宽，通过硅中介层与 GPU 封装在一起。',
    [
      {
        heading: '宽度换频率',
        body: 'HBM 用 1024 bit 以上的超宽总线与较低频率，换取比 DDR 更高的总带宽，同时单位带宽功耗更低。',
        blocks: [
          table(
            ['', '总线宽度', '频率', '路线'],
            [
              ['DDR5', '64 bit', '8 GHz 级', '窄而快，靠超频'],
              ['HBM3', '1024 bit+', '2–3 GHz', '宽而慢，靠车道多'],
            ],
            '频率继续拉高会让功耗平方级上涨；加宽总线只花面积不花电。'
          ),
          callout('warning', '代价', 'HBM 焊死在封装内，不可插拔升级；CoWoS 先进封装产能是长期瓶颈。'),
          links(['memory-wall', 'memory-hierarchy', 'kv-cache', 'nvlink'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('hbm', 'HBM'),
      web('res-hbm-wiki', 'High Bandwidth Memory', 'https://en.wikipedia.org/wiki/High_Bandwidth_Memory', 'Wikipedia', 'HBM 的结构与代际。'),
    ]
  ),
  make(
    'memory-wall',
    '内存墙',
    ['Memory Wall', '带宽墙'],
    'hardware',
    'MW',
    '算力增长快于显存带宽增长，很多训练与推理任务受限于数据搬运而不是计算本身。',
    [
      {
        heading: '为什么会被带宽卡住',
        body: '矩阵乘可以用 Tensor Core 复用数据，但逐元素算子、注意力打分与 KV Cache 读取都需要反复访问 HBM；当算术强度低时，带宽决定速度。',
        blocks: [
          callout('insight', '算术强度', '每搬运 1 字节数据能做多少次浮点运算，决定一个算子是计算受限还是带宽受限。'),
          links(['hbm', 'flops', 'kv-cache', 'quantization', 'kernel-optimization'], '相关词条'),
        ],
      },
    ],
    [noteRes('memory-wall', '内存墙')]
  ),
  make(
    'tensor-core',
    'Tensor Core',
    ['Tensor Core', '矩阵计算单元'],
    'hardware',
    'TC',
    '矩阵乘加专用单元，通过更高的数据复用把矩阵运算吞吐提升一个数量级。',
    [
      {
        heading: '与 CUDA Core 的分工',
        body: 'CUDA Core 擅长逐元素与标量运算；Tensor Core 专门执行小矩阵乘加，在低精度下吞吐远高于普通流水线。',
        blocks: [
          callout('tip', '依赖低精度', 'Tensor Core 的高吞吐通常要求 FP16 / BF16 / FP8 等低精度输入，FP32 会显著变慢。'),
          links(['flops', 'precision-formats', 'kernel-optimization', 'training-precision'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('tensor-core', 'Tensor Core'),
      web('res-tensorcore', 'NVIDIA Tensor Cores', 'https://www.nvidia.com/en-us/data-center/tensor-cores/', 'nvidia.com', 'Tensor Core 官方说明。'),
    ]
  ),
  make(
    'memory-hierarchy',
    '存储层次',
    ['Memory Hierarchy', '寄存器到 HBM'],
    'hardware',
    'MH',
    '从寄存器、共享内存、L2、HBM 到跨卡 NVLink，越远容量越大、延迟越高、带宽越低。',
    [
      {
        heading: '延迟阶梯',
        body: 'GPU 编程的核心之一是把数据尽量留在离计算单元近的层级：寄存器与共享内存远快于 HBM，但容量很小。',
        blocks: [
          table(
            ['层级', '位置', '特点'],
            [
              ['寄存器', 'SM 内', '最快、容量最小'],
              ['共享内存 / L1', 'SM 内', '线程块共享，可手动管理'],
              ['L2', 'GPU 内共享', '跨 SM 复用'],
              ['HBM', '封装内显存', '容量大、带宽高但延迟高'],
              ['NVLink', '跨 GPU', '多卡互联，远慢于片内'],
            ],
            '存储层次决定了数据复用与分块策略。'
          ),
          links(['hbm', 'nvlink', 'kernel-optimization', 'kv-cache'], '相关词条'),
        ],
      },
    ],
    [noteRes('memory-hierarchy', '存储层次')]
  ),
  make(
    'kernel-optimization',
    'Kernel 优化',
    ['Kernel Optimization', '算子优化'],
    'hardware',
    'KO',
    '通过 tiling、双缓冲、合并访存与算子融合提高数据复用、减少对 HBM 的往返搬运。',
    [
      {
        heading: '唯一母题：数据复用',
        body: '把大矩阵切成分块放进共享内存，计算时重复使用；双缓冲隐藏访存延迟；算子融合避免中间结果写回 HBM。',
        blocks: [
          callout('insight', '为什么融合有用', '像 LayerNorm、Softmax 这类逐元素算子如果各自读写 HBM，就会被带宽拖慢；融合成一个 kernel 可以显著提速。'),
          links(['triton', 'memory-wall', 'memory-hierarchy', 'tensor-core'], '相关词条'),
        ],
      },
    ],
    [noteRes('kernel-optimization', 'Kernel 优化')]
  ),
  make(
    'triton',
    'Triton',
    ['OpenAI Triton', 'Triton 语言'],
    'hardware',
    'Tr',
    '用 Python 描述分块计算，把线程块映射、共享内存与访存合并交给编译器生成 GPU kernel。',
    [
      {
        heading: '与 CUDA 的差别',
        body: 'Triton 以 block 为单位写程序，开发者关注分块大小与计算逻辑，编译器负责线程级映射与共享内存分配，降低手写 CUDA 的门槛。',
        blocks: [
          callout('tip', '适用场景', '融合算子、自定义注意力与量化 kernel 常用 Triton 快速迭代。'),
          links(['kernel-optimization', 'memory-hierarchy', 'tensor-core'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('triton', 'Triton'),
      web('res-triton-docs', 'Triton · Open-source GPU programming language', 'https://triton-lang.org/', 'triton-lang.org', 'Triton 官方文档与教程。'),
    ]
  ),
  make(
    'nvlink',
    'NVLink',
    ['NVLink', 'GPU 互联'],
    'hardware',
    'NV',
    'GPU 之间的高带宽直连，让多卡训练与推理可以把通信和计算重叠起来。',
    [
      {
        heading: '为什么需要 GPU 直连',
        body: '多卡张量并行与流水并行需要频繁交换激活或梯度；NVLink 提供远高于 PCIe 的带宽与更低延迟，使通信不再完全成为瓶颈。',
        blocks: [
          callout('tip', '与 HBM 的关系', 'HBM 解决片内显存带宽，NVLink 解决跨卡带宽；两者共同决定多卡扩展效率。'),
          links(['hbm', 'memory-hierarchy', 'memory-wall'], '相关词条'),
        ],
      },
    ],
    [
      noteRes('nvlink', 'NVLink'),
      web('res-nvlink', 'NVIDIA NVLink', 'https://www.nvidia.com/en-us/data-center/nvlink/', 'nvidia.com', 'NVLink 官方说明。'),
    ]
  ),
];
