// 扩展种子关系：连接本地笔记中的真实概念，每条关系都携带可解析的证据。
import type { Relation } from '../contracts';

const rel = (
  id: string,
  from: string,
  to: string,
  kind: Relation['kind'],
  evidenceIds: string[],
  manualReason?: string
): Relation => ({
  id: `rel-${id}`,
  from,
  to,
  kind,
  evidenceIds,
  manualReason,
  origin: 'seed',
});

export const extraRelations: Relation[] = [
  // Transformer 架构
  rel('rms-norm-related-layernorm', 'rms-norm', 'layer-normalization', 'related', ['ev-note-rms-norm'], '两者都做特征归一化；RMSNorm 省去均值中心化，只按均方根缩放。'),
  rel('rms-norm-prereq-transformer', 'rms-norm', 'transformer', 'prereq', ['ev-note-rms-norm'], 'RMSNorm 是许多现代 Transformer 使用的归一化层。'),
  rel('activation-prereq-ffn', 'activation-functions', 'feed-forward-network', 'prereq', ['ev-note-activation', 'ev-cs336-ffn-role'], 'FFN 的逐 Token 非线性变换由激活函数提供。'),
  rel('activation-prereq-swiglu', 'activation-functions', 'swiglu', 'prereq', ['ev-note-swiglu'], 'SwiGLU 的 gate 分支使用 SiLU 激活。'),
  rel('swiglu-related-ffn', 'swiglu', 'feed-forward-network', 'related', ['ev-note-swiglu'], 'SwiGLU 是门控 FFN 变体，用 SiLU 门控替代单路激活。'),
  rel('swiglu-prereq-transformer', 'swiglu', 'transformer', 'prereq', ['ev-note-swiglu'], '现代 Transformer 的 FFN 常用 SwiGLU 结构。'),
  rel('bpe-prereq-tokenization', 'bpe', 'tokenization', 'prereq', ['ev-note-bpe'], 'BPE 是子词分词的主流算法之一，决定 Token 词表如何构建。'),
  rel('tokenization-related-bpe', 'tokenization', 'bpe', 'related', ['ev-note-bpe', 'ev-cs336-token-embedding'], 'Tokenization 把文本切成 Token ID，BPE 是其典型实现。'),

  // 预训练与困惑度
  rel('pretraining-related-language-model', 'pretraining', 'language-model', 'related', ['ev-note-pretraining', 'ev-cs329z-logits'], '预训练通过自回归语言建模训练语言模型。'),
  rel('pretraining-related-autoregressive', 'pretraining', 'autoregressive-generation', 'related', ['ev-note-pretraining', 'ev-cs329z-autoregressive'], '预训练目标就是逐 Token 预测下一个 Token。'),
  rel('pretraining-related-crossentropy', 'pretraining', 'cross-entropy-loss', 'related', ['ev-note-pretraining', 'ev-cs329z-cross-entropy'], '预训练用交叉熵衡量预测分布与真实 Token 的差距。'),
  rel('perplexity-related-crossentropy', 'perplexity', 'cross-entropy-loss', 'related', ['ev-note-perplexity'], 'Perplexity 是平均交叉熵损失的指数。'),
  rel('perplexity-related-pretraining', 'perplexity', 'pretraining', 'related', ['ev-note-perplexity', 'ev-note-pretraining'], '困惑度常用于评估预训练语言模型的预测质量。'),
  rel('params-related-pretraining', 'parameters-and-activations', 'pretraining', 'related', ['ev-note-parameters'], '预训练通过反向传播更新权重参数，并产生大量激活。'),
  rel('params-related-kvcache', 'parameters-and-activations', 'kv-cache', 'related', ['ev-note-parameters', 'ev-cs329z-kv-cache'], '推理时参数固定，而 KV Cache 保存的是随上下文增长的激活。'),

  // 偏好学习与 RLHF
  rel('bradley-terry-prereq-rewardmodel', 'bradley-terry', 'reward-model', 'prereq', ['ev-note-bradley-terry', 'ev-note-reward-model'], '奖励模型的成对排序损失以 Bradley-Terry 概率模型为基础。'),
  rel('rewardmodel-prereq-rlhf', 'reward-model', 'rlhf', 'prereq', ['ev-note-reward-model', 'ev-note-rlhf'], 'RLHF 先训练奖励模型，再用它给生成结果打分。'),
  rel('policygradient-prereq-rlhf', 'policy-gradient', 'rlhf', 'prereq', ['ev-note-policy-gradient', 'ev-note-rlhf'], 'RLHF 的策略优化阶段用策略梯度类方法更新语言模型。'),
  rel('policygradient-related-autoregressive', 'policy-gradient', 'autoregressive-generation', 'related', ['ev-note-policy-gradient', 'ev-cs329z-autoregressive'], '策略梯度把自回归生成轨迹的整体回报分配到每个 Token 的对数概率。'),
  rel('rlhf-related-language-model', 'rlhf', 'language-model', 'related', ['ev-note-rlhf'], 'RLHF 用人类偏好优化语言模型的生成策略。'),
  rel('rlhf-related-pretraining', 'rlhf', 'pretraining', 'related', ['ev-note-rlhf', 'ev-note-pretraining'], 'RLHF 是预训练之后的对齐阶段。'),

  // 数值与精度
  rel('trainingprecision-related-pretraining', 'training-precision', 'pretraining', 'related', ['ev-note-training-precision'], '预训练常用 BF16 混合精度配合 FP32 主权重。'),
  rel('trainingprecision-related-formats', 'training-precision', 'precision-formats', 'related', ['ev-note-training-precision', 'ev-note-precision-formats'], '混合精度在训练中组合使用多种浮点格式。'),
  rel('floatingpoint-prereq-formats', 'floating-point', 'precision-formats', 'prereq', ['ev-note-floating-point', 'ev-note-precision-formats'], '理解符号、指数与尾数是比较不同精度格式的前提。'),
  rel('formats-prereq-quantization', 'precision-formats', 'quantization', 'prereq', ['ev-note-precision-formats', 'ev-note-quantization'], '量化把权重或激活映射到更低位的数值格式。'),
  rel('blockscaling-prereq-quantization', 'block-scaling', 'quantization', 'prereq', ['ev-note-block-scaling', 'ev-note-quantization'], '分块缩放让 FP4 等极低位宽量化保持动态范围。'),
  rel('quantization-related-kvcache', 'quantization', 'kv-cache', 'related', ['ev-note-quantization', 'ev-cs329z-kv-cache'], 'KV Cache 的显存占用可以通过量化降低。'),
  rel('quantization-related-memorywall', 'quantization', 'memory-wall', 'related', ['ev-note-quantization', 'ev-note-memory-wall'], '量化在带宽受限的推理场景中收益最明显。'),
  rel('flops-related-tensorcore', 'flops', 'tensor-core', 'related', ['ev-note-flops', 'ev-note-tensor-core'], 'Tensor Core 提供远高于普通流水线的浮点运算吞吐。'),
  rel('flops-related-memorywall', 'flops', 'memory-wall', 'related', ['ev-note-flops', 'ev-note-memory-wall'], '标称算力与实际利用率之间的差距常来自显存带宽限制。'),
  rel('flops-related-params', 'flops', 'parameters-and-activations', 'related', ['ev-note-flops', 'ev-note-parameters'], '前向 FLOPs 可按参数量与 Token 数估算。'),

  // 硬件与系统
  rel('hbm-related-memorywall', 'hbm', 'memory-wall', 'related', ['ev-note-hbm', 'ev-note-memory-wall'], 'HBM 用超宽总线提升带宽，正是为了缓解内存墙。'),
  rel('hbm-related-memoryhierarchy', 'hbm', 'memory-hierarchy', 'related', ['ev-note-hbm', 'ev-note-memory-hierarchy'], 'HBM 位于 GPU 存储层次中靠近计算、容量较大的显存层。'),
  rel('hbm-related-kvcache', 'hbm', 'kv-cache', 'related', ['ev-note-hbm', 'ev-cs329z-kv-cache'], 'KV Cache 存放在 HBM 中，长上下文时容量与带宽都吃紧。'),
  rel('memorywall-related-kvcache', 'memory-wall', 'kv-cache', 'related', ['ev-note-memory-wall', 'ev-cs329z-kv-cache'], '解码阶段反复读取 KV Cache，容易受显存带宽限制。'),
  rel('tensorcore-related-kernelopt', 'tensor-core', 'kernel-optimization', 'related', ['ev-note-tensor-core', 'ev-note-kernel-optimization'], '算子优化通过分块与数据复用喂饱 Tensor Core。'),
  rel('tensorcore-related-formats', 'tensor-core', 'precision-formats', 'related', ['ev-note-tensor-core', 'ev-note-precision-formats'], 'Tensor Core 的高吞吐依赖 FP16 / BF16 / FP8 等低精度输入。'),
  rel('memoryhierarchy-related-kernelopt', 'memory-hierarchy', 'kernel-optimization', 'related', ['ev-note-memory-hierarchy', 'ev-note-kernel-optimization'], '存储层次的延迟差异决定了 tiling 与共享内存策略。'),
  rel('kernelopt-related-triton', 'kernel-optimization', 'triton', 'related', ['ev-note-kernel-optimization', 'ev-note-triton'], 'Triton 用 Python 分块描述实现高性能 GPU kernel。'),
  rel('nvlink-related-memoryhierarchy', 'nvlink', 'memory-hierarchy', 'related', ['ev-note-nvlink', 'ev-note-memory-hierarchy'], 'NVLink 是存储层次中跨 GPU 的一层互联。'),
  rel('nvlink-related-hbm', 'nvlink', 'hbm', 'related', ['ev-note-nvlink', 'ev-note-hbm'], 'HBM 负责片内显存带宽，NVLink 负责跨卡通信带宽。'),
];
