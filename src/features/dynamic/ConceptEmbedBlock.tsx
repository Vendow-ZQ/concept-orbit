// 概念嵌入块：点击调用 onOpenConcept。

import type { ConceptEmbedBlock as ConceptEmbedBlockModel, Id } from '../../contracts';
import { EvidenceCitations } from './EvidenceCitations';

export interface ConceptEmbedBlockProps {
  block: ConceptEmbedBlockModel;
  onOpenConcept(conceptId: Id): void;
  onOpenEvidence(evidenceId: Id): void;
}

export function ConceptEmbedBlock({
  block,
  onOpenConcept,
  onOpenEvidence,
}: ConceptEmbedBlockProps) {
  return (
    <div className="dyn-concept">
      <div className="dyn-concept__body">
        <div className="dyn-meta">
          <span className="dyn-badge">概念</span>
          {block.caption ? <span>{block.caption}</span> : null}
        </div>
        <button
          type="button"
          className="dyn-concept__open"
          onClick={() => onOpenConcept(block.conceptId)}
        >
          打开概念 · <span className="dyn-mono">{block.conceptId}</span>
        </button>
      </div>
      <EvidenceCitations evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
    </div>
  );
}
