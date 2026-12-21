// 出处标记列表：有证据时渲染可点按钮，缺失时显示「补充来源」提示。

import type { Id } from '../../contracts';

export interface EvidenceCitationsProps {
  evidenceIds: Id[];
  onOpenEvidence(evidenceId: Id): void;
  /** 无证据时显示的提示文案；不传则无证据时不渲染 */
  missingHint?: string;
  className?: string;
}

export function EvidenceCitations({
  evidenceIds,
  onOpenEvidence,
  missingHint,
  className,
}: EvidenceCitationsProps) {
  const classes = ['dyn-citations', className].filter(Boolean).join(' ');

  if (evidenceIds.length === 0) {
    if (!missingHint) return null;
    return (
      <div className={classes}>
        <span className="dyn-missing-source" data-testid="missing-source">
          {missingHint}
        </span>
      </div>
    );
  }

  return (
    <div className={classes}>
      {evidenceIds.map((evidenceId, index) => (
        <button
          key={`${evidenceId}-${index}`}
          type="button"
          className="dyn-citation"
          title={evidenceId}
          aria-label={`出处 ${index + 1}：${evidenceId}`}
          data-evidence-id={evidenceId}
          onClick={() => onOpenEvidence(evidenceId)}
        >
          出处 {index + 1}
        </button>
      ))}
    </div>
  );
}
