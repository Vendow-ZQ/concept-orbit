// 知引 Concept Orbit · Softmax 纯函数（TECH.md §3.4）
// 约束：temperature 下限 0.05；返回值之和为 1（浮点误差 < 1e-9）。

export const MIN_TEMPERATURE = 0.05;
export const MAX_TEMPERATURE = 2;

/** 温度下限钳制：低于 0.05（含负数）按 0.05 处理；NaN 按 0.05 处理；Infinity 保留（结果趋于均匀分布）。 */
export function clampTemperature(temperature: number): number {
  if (Number.isNaN(temperature)) return MIN_TEMPERATURE;
  return Math.max(MIN_TEMPERATURE, temperature);
}

/** 滑杆 / 交互态使用的温度范围钳制：0.05–2.0，保留两位小数。 */
export function clampTemperatureRange(temperature: number): number {
  if (!Number.isFinite(temperature)) return 1;
  const clamped = Math.min(MAX_TEMPERATURE, Math.max(MIN_TEMPERATURE, temperature));
  return Math.round(clamped * 100) / 100;
}

/**
 * 数值稳定的 softmax：先减去缩放后的最大值，避免 exp 溢出。
 * 返回概率数组，与 logits 等长，各项非负且总和为 1。
 */
export function softmax(logits: number[], temperature: number): number[] {
  const n = logits.length;
  if (n === 0) return [];

  const t = clampTemperature(temperature);
  // 非有限 logit 视为 0，避免 NaN 污染整个分布
  const scaled = logits.map((logit) => (Number.isFinite(logit) ? logit / t : 0));
  const max = Math.max(...scaled);
  const exps = scaled.map((value) => Math.exp(value - max));
  const sum = exps.reduce((acc, value) => acc + value, 0);

  if (!Number.isFinite(sum) || sum <= 0) {
    // 理论上不会走到这里（最大项 exp(0) = 1）；作为兜底返回均匀分布
    return logits.map(() => 1 / n);
  }

  return exps.map((value) => value / sum);
}
