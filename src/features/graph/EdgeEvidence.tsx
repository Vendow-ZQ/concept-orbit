// 边证据卡片：显示关系解释（manualReason 或按类别生成）与来源引用。

import type { Id } from '../../contracts';
import { RELATION_COLORS, RELATION_KIND_LABEL } from './colors';
import { describeRelation } from './relationText';
import type { GraphEdge, ResolvedEvidence } from './types';
import './graph.css';

export interface EdgeEvidenceProps {
  edge: GraphEdge;
  conceptNames: Record<Id, string>;
  evidences: ResolvedEvidence[];
  onOpenEvidence: (evidenceId: Id, from?: 'research' | 'graph' | 'wiki') => void;
  onClose?: () => void;
}

export function EdgeEvidence({
  edge,
  conceptNames,
  evidences,
  onOpenEvidence,
  onClose,
}: EdgeEvidenceProps) {
  const fromName = conceptNames[edge.from] ?? edge.from;
  const toName = conceptNames[edge.to] ?? edge.to;
  const color = RELATION_COLORS[edge.kind];
  const isManual = Boolean(edge.manualReason);
  const explanation = edge.manualReason ?? describeRelation(edge.kind, fromName, toName);
  const arrow = edge.kind === 'related' ? '↔' : '→';

  return (
    <section
      className="graph-evidence"
      aria-label="关系说明与来源"
      style={{ borderLeftColor: color }}
    >
      <header className="graph-evidence__header">
        <span className="graph-kind-badge" style={{ color, borderColor: color }}>
          {RELATION_KIND_LABEL[edge.kind]}
        </span>
        <span className="graph-evidence__route">
          {fromName} {arrow} {toName}
        </span>
        {onClose ? (
          <button
            type="button"
            className="graph-icon-btn"
            onClick={onClose}
            aria-label="关闭关系说明"
          >
            ×
          </button>
        ) : null}
      </header>

      <p className="graph-evidence__text">
        {isManual ? <span className="graph-evidence__label">记录者理由：</span> : null}
        {explanation}
      </p>

      {evidences.length === 0 ? (
        <p className="graph-evidence__empty">这条关系暂无来源证据，可在导入或更新概念时补充出处。</p>
      ) : (
        <ul className="graph-evidence__list">
          {evidences.map((item) => (
            <li key={item.id} className="graph-evidence__item">
              {item.missing ? (
                <span className="graph-evidence__missing">来源缺失，请补充（{item.id}）</span>
              ) : (
                <button
                  type="button"
                  className="graph-citation"
                  onClick={() => onOpenEvidence(item.id, 'graph')}
                >
                  <span className="graph-citation__course">{item.course || '来源'}</span>
                  <span>
                    {item.sourceTitle} · {item.segmentLabel}
                  </span>
                </button>
              )}
              {item.quote ? (
                <span className="graph-evidence__quote">“{item.quote}”</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
