// 练习块（P1 占位）：渲染题目与提交回调，不做完整练习记录。

import { useEffect, useState } from 'react';
import type { ExerciseBlock as ExerciseBlockModel } from '../../contracts';

export interface ExerciseBlockProps {
  block: ExerciseBlockModel;
  onSubmit?: (answer: string) => void;
}

export function ExerciseBlock({ block, onSubmit }: ExerciseBlockProps) {
  const [answer, setAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setAnswer('');
    setSubmitted(false);
  }, [block.id]);

  const handleSubmit = () => {
    onSubmit?.(answer);
    setSubmitted(true);
  };

  return (
    <div className="dyn-exercise">
      <div className="dyn-header">
        <span className="dyn-badge">练习（P1）</span>
        {block.caption ? <span className="dyn-meta">{block.caption}</span> : null}
      </div>
      <p className="dyn-exercise__question">{block.question}</p>
      <label className="dyn-field">
        <span className="dyn-meta">你的答案</span>
        <textarea
          className="dyn-textarea dyn-textarea--compact"
          aria-label="练习答案"
          placeholder="写下你的答案…"
          rows={2}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
      </label>
      <div className="dyn-exercise__actions">
        <button type="button" className="dyn-btn dyn-btn--primary" onClick={handleSubmit}>
          提交答案
        </button>
      </div>
      {submitted ? (
        <div className="dyn-exercise__feedback" role="status">
          <p className="dyn-meta">已记录本次作答（P1 将接入练习记录）。</p>
          {block.explanation ? <p>{block.explanation}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
