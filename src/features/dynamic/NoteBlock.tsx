// 笔记块：可编辑，失焦或 Enter 提交调用 onEditText。

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Id, NoteBlock as NoteBlockModel } from '../../contracts';
import { EvidenceCitations } from './EvidenceCitations';

export interface NoteBlockProps {
  block: NoteBlockModel;
  onEditText(blockId: Id, text: string): void;
  onOpenEvidence(evidenceId: Id): void;
}

export function NoteBlock({ block, onEditText, onOpenEvidence }: NoteBlockProps) {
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
    <div className="dyn-note">
      <div className="dyn-meta">
        <span className="dyn-badge">笔记</span>
        {block.caption ? <span>{block.caption}</span> : null}
      </div>
      <textarea
        className="dyn-textarea"
        aria-label="笔记内容"
        placeholder="写下你的笔记…"
        value={value}
        rows={Math.max(2, Math.min(10, Math.ceil(value.length / 44) || 2))}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
      <EvidenceCitations evidenceIds={block.evidenceIds} onOpenEvidence={onOpenEvidence} />
    </div>
  );
}
