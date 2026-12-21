// 段落块：可编辑，失焦或 Enter 提交调用 onEditText。

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Id, ParagraphBlock as ParagraphBlockModel } from '../../contracts';
import { EvidenceCitations } from './EvidenceCitations';

export interface ParagraphBlockProps {
  block: ParagraphBlockModel;
  onEditText(blockId: Id, text: string): void;
  onOpenEvidence(evidenceId: Id): void;
}

function textareaRows(text: string): number {
  return Math.max(2, Math.min(12, Math.ceil(text.length / 44)));
}

export function ParagraphBlock({ block, onEditText, onOpenEvidence }: ParagraphBlockProps) {
  const [value, setValue] = useState(block.text);
  const lastCommitted = useRef<string | null>(null);

  useEffect(() => {
    setValue(block.text);
    lastCommitted.current = null;
  }, [block.text]);

  const commit = () => {
    if (value === block.text || value === lastCommitted.current) return;
    lastCommitted.current = value;
    onEditText(block.id, value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      commit();
    }
  };

  return (
    <div className="dyn-paragraph">
      {block.caption ? <div className="dyn-meta">{block.caption}</div> : null}
      <textarea
        className="dyn-textarea"
        aria-label="段落内容"
        value={value}
        rows={textareaRows(value)}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
      <EvidenceCitations
        evidenceIds={block.evidenceIds}
        onOpenEvidence={onOpenEvidence}
        missingHint="补充来源"
      />
    </div>
  );
}
