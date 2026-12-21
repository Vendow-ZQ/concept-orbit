// 本地 AI 计算知识库笔记：作为真实来源写入种子，支撑新增概念与关系证据。
import type { Evidence, Source } from '../contracts';

const segments: Array<{ id: string; label: string; text: string }> = [
  {
    id: 'notes-rms-norm',
    label: '笔记 · RMSNorm',
    text: 'RMSNorm（Root Mean Square Layer Normalization）按隐藏特征的均方根调整数值尺度，不做均值中心化。',
  },
  {
    id: 'notes-swiglu',
    label: '笔记 · SwiGLU',
    text: 'SwiGLU 是一种门控 FFN：将输入投影成两组特征，通过 SiLU 和逐元素乘法形成输入相关的特征变换。',
  },
  {
    id: 'notes-activation',
    label: '笔记 · 激活函数',
    text: 'ReLU 正值放行、负值截断；GELU 用标准正态累积分布做平滑门控；SiLU 等于输入乘以 Sigmoid。',
  },
  {
    id: 'notes-bpe',
    label: '笔记 · BPE',
    text: 'BPE 从字符或字节开始，反复合并语料中最高频的相邻符号对，得到可复用的子词词表。',
  },
  {
    id: 'notes-parameters',
    label: '笔记 · 参数与激活',
    text: '权重是训练得到、推理时固定的参数；激活是前向计算中随输入产生的中间张量；梯度只在训练时出现。',
  },
  {
    id: 'notes-pretraining',
    label: '笔记 · 预训练',
    text: '预训练是在海量文本上做自回归语言建模：给定前文预测下一个 Token，用交叉熵损失更新全部参数。',
  },
  {
    id: 'notes-perplexity',
    label: '笔记 · 困惑度',
    text: 'Perplexity 是交叉熵损失的指数，反映模型对真实 Token 序列的平均预测困惑程度。',
  },
  {
    id: 'notes-bradley-terry',
    label: '笔记 · Bradley-Terry',
    text: 'Bradley-Terry 模型把两个回答的奖励差经过 Sigmoid 映射成人类更偏好其中一个的概率。',
  },
  {
    id: 'notes-reward-model',
    label: '笔记 · 奖励模型',
    text: '奖励模型从成对的人类排序数据中学习标量奖励，为后续策略优化提供可微的偏好信号。',
  },
  {
    id: 'notes-policy-gradient',
    label: '笔记 · 策略梯度',
    text: '策略梯度用采样轨迹的对数概率乘以奖励来估计梯度，提高高回报生成序列的概率。',
  },
  {
    id: 'notes-rlhf',
    label: '笔记 · RLHF',
    text: 'RLHF 先训练奖励模型，再用强化学习优化生成策略，让模型输出更符合人类偏好。',
  },
  {
    id: 'notes-training-precision',
    label: '笔记 · 训练精度',
    text: '训练常用 FP32 主权重配合 BF16 混合精度前向反向；推理则更激进地使用 FP16、FP8 甚至 FP4 权重。',
  },
  {
    id: 'notes-floating-point',
    label: '笔记 · 浮点数',
    text: '浮点数由符号、指数和尾数组成，用相对精度换取更大的动态范围；BF16 保留 FP32 的指数位。',
  },
  {
    id: 'notes-precision-formats',
    label: '笔记 · 精度格式',
    text: 'FP32 有 8 位指数与 23 位尾数；BF16 有 8 位指数与 7 位尾数；FP16 有 5 位指数与 10 位尾数。',
  },
  {
    id: 'notes-quantization',
    label: '笔记 · 量化',
    text: '量化是用更少的位表示权重或激活来节省显存和带宽；推理只做前向、误差不累积，所以能容忍量化。',
  },
  {
    id: 'notes-block-scaling',
    label: '笔记 · 分块缩放',
    text: 'FP4 只有 16 个可表示数值，分块缩放为每一小块共享一个高精度 scale，在极小位宽下保住动态范围。',
  },
  {
    id: 'notes-flops',
    label: '笔记 · FLOPs',
    text: 'FLOP 是一次浮点运算；FLOPS 是每秒浮点运算次数；模型一次前向的计算量通常按参数量与 Token 数估算。',
  },
  {
    id: 'notes-hbm',
    label: '笔记 · HBM',
    text: 'HBM 把多层 DRAM 竖着叠起来，用超宽总线换取更大的总带宽，并通过硅中介层与 GPU 封装在一起。',
  },
  {
    id: 'notes-memory-wall',
    label: '笔记 · 内存墙',
    text: '算力增长快于显存带宽增长，很多推理与训练任务受限于数据搬运而不是计算本身，这就是内存墙。',
  },
  {
    id: 'notes-tensor-core',
    label: '笔记 · Tensor Core',
    text: 'Tensor Core 是矩阵乘加专用单元，通过更高的数据复用把矩阵运算的吞吐提升一个数量级。',
  },
  {
    id: 'notes-memory-hierarchy',
    label: '笔记 · 存储层次',
    text: '从寄存器、共享内存、L2、HBM 到跨卡 NVLink，存储层次越远容量越大、延迟越高、带宽越低。',
  },
  {
    id: 'notes-kernel-optimization',
    label: '笔记 · Kernel 优化',
    text: 'Kernel 优化的母题是数据复用：tiling、双缓冲、合并访存与算子融合都是为了减少对 HBM 的往返搬运。',
  },
  {
    id: 'notes-triton',
    label: '笔记 · Triton',
    text: 'Triton 用 Python 描述分块计算，把线程块映射、共享内存与访存合并交给编译器生成 GPU kernel。',
  },
  {
    id: 'notes-nvlink',
    label: '笔记 · NVLink',
    text: 'NVLink 提供 GPU 之间的高带宽直连，让多卡训练与推理可以把通信和计算重叠起来。',
  },
];

export const notesSource: Source = {
  id: 'notes-vault',
  title: 'AI 计算知识库 · 本地笔记',
  course: 'Notes',
  kind: 'note',
  version: '2026-12',
  segments: segments.map((segment) => ({
    id: segment.id,
    sourceId: 'notes-vault',
    label: segment.label,
    text: segment.text,
  })),
};

export const notesEvidences: Evidence[] = segments.map((segment) => ({
  id: `ev-note-${segment.id.replace(/^notes-/, '')}`,
  sourceId: 'notes-vault',
  segmentId: segment.id,
  quote: segment.text,
}));
