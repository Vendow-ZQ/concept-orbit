// 温度实验块：固定 logits + 温度滑杆，实时显示每个 token 的概率与概率条。

import { useEffect, useId, useMemo, useState } from 'react';
import type {
  Block,
  ExperimentBlock as ExperimentBlockModel,
  ExperimentParams,
  Id,
} from '../../contracts';
import { EvidenceCitations } from './EvidenceCitations';
import {
  MAX_TEMPERATURE,
  MIN_TEMPERATURE,
  clampTemperatureRange,
  softmax,
} from './softmax';

export interface TemperatureExperimentProps {
  block: ExperimentBlockModel;
  /** 当前生效温度（来自 interactions 或块初始参数） */
  temperature: number;
  onTemperatureChange(temperature: number): void;
  onKeep(block: Block, runtime: { params?: ExperimentParams; observation?: string }): void;
  onOpenEvidence(evidenceId: Id): void;
}

/** 温度显示保留 1–2 位小数：0.7 → "0.7"，0.75 → "0.75"，1 → "1.0" */
export function formatTemperature(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded * 10) ? rounded.toFixed(1) : rounded.toFixed(2);
}

export function tokenLabel(index: number): string {
  if (index < 26) return `Token ${String.fromCharCode(65 + index)}`;
  return `Token ${index + 1}`;
}

export function TemperatureExperiment({
  block,
  temperature,
  onTemperatureChange,
  onKeep,
  onOpenEvidence,
}: TemperatureExperimentProps) {
  const sliderId = useId();
  const [localTemperature, setLocalTemperature] = useState(() =>
    clampTemperatureRange(temperature)
  );
  const [observation, setObservation] = useState(block.observation ?? '');

  // 外部交互态 / 持久块参数变化时同步；block.update 不会改动 temperature，因此不会重置滑杆。
  useEffect(() => {
    setLocalTemperature(clampTemperatureRange(temperature));
  }, [temperature]);

  useEffect(() => {
    setObservation(block.observation ?? '');
  }, [block.observation]);

  const effectiveTemperature = clampTemperatureRange(localTemperature);
  const probabilities = useMemo(
    () => softmax(block.params.logits, effectiveTemperature),
    [block.params.logits, effectiveTemperature]
  );

  const handleChange = (value: string) => {
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed)) return;
    const next = clampTemperatureRange(parsed);
    setLocalTemperature(next);
    onTemperatureChange(next);
  };

  const handleKeep = () => {
    const trimmedObservation = observation.trim();
    const params: ExperimentParams = {
      template: block.params.template,
      logits: [...block.params.logits],
      temperature: effectiveTemperature,
    };
    const observationValue = trimmedObservation || block.observation;
    onKeep(
      {
        ...block,
        params,
        ...(observationValue ? { observation: observationValue } : {}),
      },
      {
        params,
        ...(trimmedObservation ? { observation: trimmedObservation } : {}),
      }
    );
  };

  const badgeText = block.caption?.includes('实时模型') ? '实时模型' : '本地示例';

  return (
    <div className="dyn-experiment">
      <div className="dyn-header">
        <h3 className="dyn-title">{block.title}</h3>
        <span className="dyn-badge" data-testid="origin-badge">
          {badgeText}
        </span>
        {block.caption && block.caption !== badgeText ? (
          <span className="dyn-meta">{block.caption}</span>
        ) : null}
        <div className="dyn-actions">
          <button type="button" className="dyn-btn dyn-btn--primary" onClick={handleKeep}>
            保留到本页
          </button>
        </div>
      </div>

      <div className="dyn-exp__grid">
        <div className="dyn-exp__control">
          <label className="dyn-exp__label" htmlFor={sliderId}>
            温度 T
          </label>
          <div className="dyn-exp__temp-value" data-testid="temperature-value">
            T = {formatTemperature(effectiveTemperature)}
          </div>
          <input
            id={sliderId}
            className="dyn-exp__range"
            type="range"
            min={MIN_TEMPERATURE}
            max={MAX_TEMPERATURE}
            step={0.05}
            value={effectiveTemperature}
            aria-label="温度"
            aria-valuetext={`温度 ${formatTemperature(effectiveTemperature)}`}
            onChange={(event) => handleChange(event.target.value)}
          />
          <div className="dyn-exp__ticks" aria-hidden="true">
            <span>{formatTemperature(MIN_TEMPERATURE)}</span>
            <span>1.0</span>
            <span>{formatTemperature(MAX_TEMPERATURE)}</span>
          </div>
          <p className="dyn-exp__formula">
            pᵢ(T) = exp(zᵢ / T) / Σⱼ exp(zⱼ / T)
            <br />
            固定 logits：[{block.params.logits.join(', ')}]
          </p>
        </div>

        <div className="dyn-exp__bars" aria-label="各候选 token 的概率分布">
          {block.params.logits.map((logit, index) => {
            const probability = probabilities[index] ?? 0;
            const percent = Math.max(0, Math.min(100, probability * 100));
            return (
              <div
                key={index}
                className="dyn-exp__row"
                data-testid={`prob-row-${index}`}
                data-probability={probability.toFixed(6)}
              >
                <span className="dyn-exp__token">
                  {tokenLabel(index)}
                  <span className="dyn-exp__logit">z={logit}</span>
                </span>
                <div
                  className="dyn-exp__bar-track"
                  role="progressbar"
                  aria-label={`${tokenLabel(index)} 概率`}
                  aria-valuemin={0}
                  aria-valuemax={1}
                  aria-valuenow={Number(probability.toFixed(4))}
                >
                  <div className="dyn-exp__bar-fill" style={{ width: `${percent}%` }} />
                </div>
                <span className="dyn-exp__prob" data-testid={`prob-value-${index}`}>
                  {probability.toFixed(3)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="dyn-exp__observation">
        <label className="dyn-field">
          <span className="dyn-meta">我的观察</span>
          <textarea
            className="dyn-textarea dyn-textarea--compact"
            aria-label="实验观察"
            placeholder="拖动温度，记下分布从尖锐到平坦的变化…"
            rows={2}
            value={observation}
            onChange={(event) => setObservation(event.target.value)}
          />
        </label>
      </div>

      <div className="dyn-exp__sources">
        <span className="dyn-meta">来源</span>
        <EvidenceCitations
          evidenceIds={block.evidenceIds}
          onOpenEvidence={onOpenEvidence}
          missingHint="补充来源"
        />
      </div>
    </div>
  );
}
