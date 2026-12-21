import { describe, expect, it } from 'vitest';
import {
  MAX_TEMPERATURE,
  MIN_TEMPERATURE,
  clampTemperature,
  clampTemperatureRange,
  softmax,
} from '../softmax';

function sum(values: number[]): number {
  return values.reduce((acc, value) => acc + value, 0);
}

describe('softmax', () => {
  it('T=1 时 logits [2,1,0] 得到标准分布', () => {
    const probs = softmax([2, 1, 0], 1);
    expect(probs).toHaveLength(3);
    expect(probs[0]).toBeCloseTo(0.6652409558, 9);
    expect(probs[1]).toBeCloseTo(0.2447284711, 9);
    expect(probs[2]).toBeCloseTo(0.0900305732, 9);
    expect(Math.abs(sum(probs) - 1)).toBeLessThan(1e-9);
  });

  it('概率非负且总和为 1（多组输入）', () => {
    const cases: Array<[number[], number]> = [
      [[2, 1, 0], 0.7],
      [[2, 1, 0], 2],
      [[0, 0, 0, 0], 1],
      [[-3, 1.5, 7.2, 0.4], 0.35],
      [[1000, 0], 1],
      [[-1000, -1001], 1],
      [[1, 2, 3, 4, 5], 1.37],
    ];
    for (const [logits, temperature] of cases) {
      const probs = softmax(logits, temperature);
      expect(probs).toHaveLength(logits.length);
      for (const p of probs) {
        expect(Number.isFinite(p)).toBe(true);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(sum(probs) - 1)).toBeLessThan(1e-9);
    }
  });

  it('温度下限 0.05：0 与负数按 0.05 处理', () => {
    const atMin = softmax([2, 1, 0], MIN_TEMPERATURE);
    expect(softmax([2, 1, 0], 0)).toEqual(atMin);
    expect(softmax([2, 1, 0], -3)).toEqual(atMin);
    expect(softmax([2, 1, 0], Number.NaN)).toEqual(atMin);
    expect(clampTemperature(0)).toBe(0.05);
    expect(clampTemperature(-1)).toBe(0.05);
    expect(clampTemperature(0.5)).toBe(0.5);
  });

  it('极端低温：分布尖锐但仍有限且和为 1', () => {
    const probs = softmax([2, 1, 0], 0.05);
    expect(probs[0]).toBeGreaterThan(0.999999);
    expect(probs[1]).toBeGreaterThan(0);
    expect(probs[2]).toBeGreaterThanOrEqual(0);
    expect(Math.abs(sum(probs) - 1)).toBeLessThan(1e-9);
  });

  it('极端高温：分布趋于均匀', () => {
    const probs = softmax([2, 1, 0], 1e6);
    for (const p of probs) {
      expect(p).toBeCloseTo(1 / 3, 6);
    }
    const infinite = softmax([2, 1, 0], Number.POSITIVE_INFINITY);
    expect(infinite).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  it('极大 logits 不发生溢出', () => {
    const probs = softmax([1000, 0], 0.05);
    expect(probs).toEqual([1, 0]);
    expect(Number.isFinite(probs[0])).toBe(true);
  });

  it('温度降低使分布更尖锐', () => {
    const sharp = softmax([2, 1, 0], 0.5);
    const flat = softmax([2, 1, 0], 2);
    expect(sharp[0]).toBeGreaterThan(flat[0]);
    expect(sharp[2]).toBeLessThan(flat[2]);
  });

  it('空 logits 返回空数组', () => {
    expect(softmax([], 1)).toEqual([]);
  });

  it('clampTemperatureRange 限制在 0.05–2.0', () => {
    expect(clampTemperatureRange(0.01)).toBe(MIN_TEMPERATURE);
    expect(clampTemperatureRange(9)).toBe(MAX_TEMPERATURE);
    expect(clampTemperatureRange(0.7)).toBe(0.7);
    expect(clampTemperatureRange(Number.NaN)).toBe(1);
  });
});
