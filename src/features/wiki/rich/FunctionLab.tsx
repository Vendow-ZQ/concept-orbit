// Intelligent UI · 动态函数实验室：拖动参数实时重绘 SVG 曲线与概率柱。
import { useMemo, useState } from 'react';
import { Latex } from './Latex';

export interface FunctionLabProps {
  demo: 'softmax-temperature' | 'attention-scaling';
  title?: string;
  caption?: string;
}

function softmaxWithTemperature(logits: number[], temperature: number): number[] {
  const t = Math.max(0.05, temperature);
  const scaled = logits.map((z) => z / t);
  const max = Math.max(...scaled);
  const exps = scaled.map((z) => Math.exp(z - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function softmaxScores(scores: number[], scale: number): number[] {
  const scaled = scores.map((s) => s * scale);
  const max = Math.max(...scaled);
  const exps = scaled.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function linePath(points: Array<[number, number]>): string {
  return points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
}

const CHART = { width: 640, height: 270, left: 56, right: 616, top: 24, bottom: 224 };
const CURVE_COLORS = ['#0e7c86', '#d97706', '#b42318'];

function SoftmaxTemperatureLab() {
  const [temperature, setTemperature] = useState(1);
  const logits = [2, 1, 0];
  const probs = softmaxWithTemperature(logits, temperature);
  const entropy = -probs.reduce((sum, p) => sum + (p > 0 ? p * Math.log(p) : 0), 0);

  const curves = useMemo(() => {
    return logits.map((_, logitIndex) => {
      const points: Array<[number, number]> = [];
      for (let i = 0; i <= 120; i++) {
        const t = 0.1 + (i / 120) * (3 - 0.1);
        const p = softmaxWithTemperature(logits, t)[logitIndex];
        const x = CHART.left + ((t - 0.1) / (3 - 0.1)) * (CHART.right - CHART.left);
        const y = CHART.bottom - p * (CHART.bottom - CHART.top);
        points.push([x, y]);
      }
      return linePath(points);
    });
  }, []);

  const currentX =
    CHART.left + ((temperature - 0.1) / (3 - 0.1)) * (CHART.right - CHART.left);

  return (
    <div className="lab-card">
      <div className="lab-card__head">
        <span className="lab-badge">Intelligent UI</span>
        <div className="lab-card__title">
          <strong>Softmax 概率随温度 T 的变化</strong>
          <span className="wiki-muted wiki-small">固定 logits [2, 1, 0]</span>
        </div>
      </div>

      <div className="lab-formula">
        <Latex latex="p_i(T)=\frac{e^{z_i/T}}{\sum_j e^{z_j/T}}" display />
      </div>

      <div className="lab-grid">
        <div className="lab-chart">
          <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-label="不同温度下三个 logits 的概率曲线">
            {[0, 0.25, 0.5, 0.75, 1].map((v) => {
              const y = CHART.bottom - v * (CHART.bottom - CHART.top);
              return (
                <g key={v}>
                  <line x1={CHART.left} y1={y} x2={CHART.right} y2={y} className="lab-grid-line" />
                  <text x={CHART.left - 10} y={y + 4} textAnchor="end" className="lab-tick">
                    {v.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {[0.1, 0.7, 1.4, 2.2, 3].map((t) => {
              const x = CHART.left + ((t - 0.1) / (3 - 0.1)) * (CHART.right - CHART.left);
              return (
                <g key={t}>
                  <line x1={x} y1={CHART.top} x2={x} y2={CHART.bottom} className="lab-grid-line" />
                  <text x={x} y={CHART.bottom + 18} textAnchor="middle" className="lab-tick">
                    {t}
                  </text>
                </g>
              );
            })}
            <line x1={CHART.left} y1={CHART.bottom} x2={CHART.right} y2={CHART.bottom} className="lab-axis" />
            <line x1={CHART.left} y1={CHART.top} x2={CHART.left} y2={CHART.bottom} className="lab-axis" />
            {curves.map((path, index) => (
              <path key={index} d={path} fill="none" stroke={CURVE_COLORS[index]} strokeWidth="2.5" />
            ))}
            <line x1={currentX} y1={CHART.top} x2={currentX} y2={CHART.bottom} className="lab-marker-line" />
            {probs.map((p, index) => {
              const y = CHART.bottom - p * (CHART.bottom - CHART.top);
              return (
                <circle
                  key={index}
                  cx={currentX}
                  cy={y}
                  r="5"
                  fill={CURVE_COLORS[index]}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              );
            })}
            <text x={(CHART.left + CHART.right) / 2} y={CHART.height - 6} textAnchor="middle" className="lab-axis-label">
              温度 T（0.1 → 3.0）
            </text>
          </svg>
        </div>

        <div className="lab-panel">
          <label className="lab-slider" htmlFor="lab-temperature">
            <span>
              温度 T <strong className="mono">{temperature.toFixed(2)}</strong>
            </span>
            <input
              id="lab-temperature"
              type="range"
              min="0.1"
              max="3"
              step="0.05"
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
            />
          </label>
          <div className="lab-bars" aria-label="当前概率分布">
            {probs.map((p, index) => (
              <div key={index} className="lab-bar-row">
                <span className="lab-bar-label">z{index + 1}</span>
                <div className="lab-bar-track">
                  <div
                    className="lab-bar-fill"
                    style={{
                      width: `${Math.round(p * 100)}%`,
                      backgroundColor: CURVE_COLORS[index],
                    }}
                  />
                </div>
                <span className="mono lab-bar-value">{(p * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <div className="lab-stats">
            <span>熵 H = <strong className="mono">{entropy.toFixed(3)}</strong> nats</span>
            <span className="wiki-muted wiki-small">
              T &lt; 1 更尖锐；T &gt; 1 更平坦
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AttentionScalingLab() {
  const [dk, setDk] = useState(8);
  const baseScores = [2.0, 1.0, 0.5, -0.5, -1.0];
  const scale = 1 / Math.sqrt(dk);
  const weights = softmaxScores(baseScores, scale);

  const curve = useMemo(() => {
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= 120; i++) {
      const value = 1 + (i / 120) * 127;
      const w = softmaxScores(baseScores, 1 / Math.sqrt(value));
      const maxW = Math.max(...w);
      const x = CHART.left + (Math.log(value) / Math.log(128)) * (CHART.right - CHART.left);
      const y = CHART.bottom - maxW * (CHART.bottom - CHART.top);
      points.push([x, y]);
    }
    return linePath(points);
  }, []);

  const currentX = CHART.left + (Math.log(dk) / Math.log(128)) * (CHART.right - CHART.left);
  const maxWeight = Math.max(...weights);
  const currentY = CHART.bottom - maxWeight * (CHART.bottom - CHART.top);

  return (
    <div className="lab-card">
      <div className="lab-card__head">
        <span className="lab-badge">Intelligent UI</span>
        <div className="lab-card__title">
          <strong>缩放因子 1/√d_k 如何影响注意力权重</strong>
          <span className="wiki-muted wiki-small">固定点积分数 [2, 1, 0.5, −0.5, −1]</span>
        </div>
      </div>

      <div className="lab-formula">
        <Latex latex="a_i=\operatorname{softmax}\!\left(\frac{q\cdot k_i}{\sqrt{d_k}}\right)" display />
      </div>

      <div className="lab-grid">
        <div className="lab-chart">
          <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-label="最大注意力权重随 d_k 的变化曲线">
            {[0, 0.25, 0.5, 0.75, 1].map((v) => {
              const y = CHART.bottom - v * (CHART.bottom - CHART.top);
              return (
                <g key={v}>
                  <line x1={CHART.left} y1={y} x2={CHART.right} y2={y} className="lab-grid-line" />
                  <text x={CHART.left - 10} y={y + 4} textAnchor="end" className="lab-tick">
                    {v.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {[1, 2, 4, 8, 16, 32, 64, 128].map((v) => {
              const x = CHART.left + (Math.log(v) / Math.log(128)) * (CHART.right - CHART.left);
              return (
                <g key={v}>
                  <line x1={x} y1={CHART.top} x2={x} y2={CHART.bottom} className="lab-grid-line" />
                  <text x={x} y={CHART.bottom + 18} textAnchor="middle" className="lab-tick">
                    {v}
                  </text>
                </g>
              );
            })}
            <line x1={CHART.left} y1={CHART.bottom} x2={CHART.right} y2={CHART.bottom} className="lab-axis" />
            <line x1={CHART.left} y1={CHART.top} x2={CHART.left} y2={CHART.bottom} className="lab-axis" />
            <path d={curve} fill="none" stroke="#0e7c86" strokeWidth="2.5" />
            <line x1={currentX} y1={CHART.top} x2={currentX} y2={CHART.bottom} className="lab-marker-line" />
            <circle cx={currentX} cy={currentY} r="5" fill="#0e7c86" stroke="#ffffff" strokeWidth="2" />
            <text x={(CHART.left + CHART.right) / 2} y={CHART.height - 6} textAnchor="middle" className="lab-axis-label">
              Head Dimension d_k（对数刻度 1 → 128）
            </text>
          </svg>
        </div>

        <div className="lab-panel">
          <label className="lab-slider" htmlFor="lab-dk">
            <span>
              d_k <strong className="mono">{dk}</strong>
              <span className="wiki-muted wiki-small">（缩放 1/√d_k = {scale.toFixed(3)}）</span>
            </span>
            <input
              id="lab-dk"
              type="range"
              min="1"
              max="128"
              step="1"
              value={dk}
              onChange={(event) => setDk(Number(event.target.value))}
            />
          </label>
          <div className="lab-bars" aria-label="当前注意力权重">
            {weights.map((w, index) => (
              <div key={index} className="lab-bar-row">
                <span className="lab-bar-label">K{index + 1}</span>
                <div className="lab-bar-track">
                  <div
                    className="lab-bar-fill"
                    style={{
                      width: `${Math.round(w * 100)}%`,
                      backgroundColor: CURVE_COLORS[index % CURVE_COLORS.length],
                    }}
                  />
                </div>
                <span className="mono lab-bar-value">{(w * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <div className="lab-stats">
            <span>最大权重 = <strong className="mono">{(maxWeight * 100).toFixed(1)}%</strong></span>
            <span className="wiki-muted wiki-small">d_k 越大，缩放后分数越平缓</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FunctionLab({ demo, title, caption }: FunctionLabProps) {
  return (
    <figure className="wiki-lab-figure">
      {title ? <figcaption className="wiki-lab-title">{title}</figcaption> : null}
      {demo === 'softmax-temperature' ? <SoftmaxTemperatureLab /> : <AttentionScalingLab />}
      {caption ? <figcaption className="wiki-figcaption">{caption}</figcaption> : null}
    </figure>
  );
}
