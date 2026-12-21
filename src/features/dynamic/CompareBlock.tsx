// 对照块：两列要点 + 每行出处标记，支持「保留到本页」。

import { useEffect, useState } from 'react';
import type {
  Block,
  CompareBlock as CompareBlockModel,
  ExperimentParams,
  Id,
} from '../../contracts';
import { EvidenceCitations } from './EvidenceCitations';
import { uniqueEvidenceIds } from './localScripts';

export interface CompareBlockProps {
  block: CompareBlockModel;
  onOpenEvidence(evidenceId: Id): void;
  onKeep(block: Block, runtime: { params?: ExperimentParams; observation?: string }): void;
}

export function CompareBlock({ block, onOpenEvidence, onKeep }: CompareBlockProps) {
  const [note, setNote] = useState(block.caption ?? '');

  useEffect(() => {
    setNote(block.caption ?? '');
  }, [block.caption]);

  const rowEvidenceIds = uniqueEvidenceIds(block.rows.flatMap((row) => row.evidenceIds));
  const mergedEvidenceIds = uniqueEvidenceIds([...block.evidenceIds, ...rowEvidenceIds]);
  const extraEvidenceIds = mergedEvidenceIds.filter((id) => !rowEvidenceIds.includes(id));

  const handleKeep = () => {
    const trimmed = note.trim();
    const caption = trimmed || block.caption;
    onKeep(
      {
        ...block,
        evidenceIds: mergedEvidenceIds,
        ...(caption ? { caption } : {}),
      },
      { observation: trimmed || undefined }
    );
  };

  return (
    <div className="dyn-compare">
      <div className="dyn-header">
        <h3 className="dyn-title">{block.title}</h3>
        <span className="dyn-badge">{block.caption?.includes('实时模型') ? '实时模型' : '本地整理'}</span>
        <div className="dyn-actions">
          <button type="button" className="dyn-btn dyn-btn--primary" onClick={handleKeep}>
            保留到本页
          </button>
        </div>
      </div>

      <div className="dyn-compare__scroll">
        <table className="dyn-compare__table">
          <thead>
            <tr>
              <th scope="col">
                <span className="dyn-sr-only">维度</span>
              </th>
              <th scope="col">{block.columns[0]}</th>
              <th scope="col">{block.columns[1]}</th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, index) => (
              <FragmentRow
                key={`${row.dimension}-${index}`}
                dimension={row.dimension}
                left={row.left}
                right={row.right}
                evidenceIds={row.evidenceIds}
                onOpenEvidence={onOpenEvidence}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="dyn-compare__footer">
        <label className="dyn-field">
          <span className="dyn-meta">说明（随对照一起保留）</span>
          <textarea
            className="dyn-textarea dyn-textarea--compact"
            aria-label="对照说明"
            placeholder="可选：写一句对照结论或提醒…"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {extraEvidenceIds.length > 0 ? (
          <EvidenceCitations
            evidenceIds={extraEvidenceIds}
            onOpenEvidence={onOpenEvidence}
            className="dyn-compare__extra"
          />
        ) : null}
        {mergedEvidenceIds.length === 0 ? (
          <EvidenceCitations
            evidenceIds={[]}
            onOpenEvidence={onOpenEvidence}
            missingHint="补充来源"
          />
        ) : null}
      </div>
    </div>
  );
}

interface FragmentRowProps {
  dimension: string;
  left: string;
  right: string;
  evidenceIds: Id[];
  onOpenEvidence(evidenceId: Id): void;
}

function FragmentRow({ dimension, left, right, evidenceIds, onOpenEvidence }: FragmentRowProps) {
  return (
    <>
      <tr className="dyn-compare__row">
        <th scope="row">{dimension}</th>
        <td>{left}</td>
        <td>{right}</td>
      </tr>
      <tr className="dyn-compare__evidence-row" data-row-index={dimension}>
        <td />
        <td colSpan={2}>
          <EvidenceCitations
            evidenceIds={evidenceIds}
            onOpenEvidence={onOpenEvidence}
            missingHint="补充来源"
          />
        </td>
      </tr>
    </>
  );
}
