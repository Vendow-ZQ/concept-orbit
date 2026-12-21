// 页底提问框：显示当前段落、本轮资料 chips（可逐枚移除）、自由提问与快捷动作

import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { GenerationAction, Id, ParagraphBlock, Source } from '../../contracts';

export interface AskBoxProps {
  paragraph?: ParagraphBlock;
  sources: Source[];
  selectedSourceIds: Id[];
  onRemoveSource: (sourceId: Id) => void;
  /** 返回 true 表示已处理（清空输入）；false 表示本地示例未覆盖该提问 */
  onAsk: (question: string) => boolean;
  onQuickAction: (action: GenerationAction) => void;
  notice?: string | null;
  generating?: boolean;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function AskBox({
  paragraph,
  sources,
  selectedSourceIds,
  onRemoveSource,
  onAsk,
  onQuickAction,
  notice,
  generating,
}: AskBoxProps) {
  const [question, setQuestion] = useState('');
  const [localHint, setLocalHint] = useState<string | null>(null);

  const sourceById = new Map(sources.map((source) => [source.id, source]));

  const submit = () => {
    const clean = question.trim();
    if (!clean) {
      setLocalHint('请输入问题，或点下方快捷动作。');
      return;
    }
    const handled = onAsk(clean);
    if (handled) {
      setQuestion('');
    }
    setLocalHint(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <section className="ask-box" aria-label="页底提问">
      <div className="ask-box__context">
        <span className="ask-box__label">当前段落</span>
        <span className="ask-box__paragraph">
          {paragraph ? truncate(paragraph.text, 72) : '请先在正文选择一个段落'}
        </span>
      </div>

      <div className="ask-box__sources" aria-label="本轮资料">
        <span className="ask-box__label">本轮资料</span>
        {selectedSourceIds.length === 0 ? (
          <span className="muted">未选择资料</span>
        ) : (
          <ul className="source-chips">
            {selectedSourceIds.map((sourceId) => {
              const source = sourceById.get(sourceId);
              const label = source ? `${source.course} · ${source.title}` : sourceId;
              return (
                <li key={sourceId} className="source-chip" title={label}>
                  <span className="source-chip__text">{source ? source.course : sourceId}</span>
                  <button
                    type="button"
                    className="source-chip__remove"
                    aria-label={`移除资料 ${source ? source.title : sourceId}`}
                    onClick={() => onRemoveSource(sourceId)}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <label className="ask-box__label" htmlFor="research-ask-input">
        就这段继续问
      </label>
      <div className="ask-box__input-row">
        <textarea
          id="research-ask-input"
          className="ask-box__input"
          rows={2}
          value={question}
          placeholder="就这段继续问，或试一个实验…（Enter 发送，Shift+Enter 换行）"
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="btn btn--primary" onClick={submit}>
          提问
        </button>
      </div>

      <div className="ask-box__quick" role="group" aria-label="快捷动作">
        <button type="button" className="btn btn--small" onClick={() => onQuickAction('explain')}>
          解释
        </button>
        <button
          type="button"
          className="btn btn--small"
          onClick={() => onQuickAction('compare')}
        >
          用其他来源对照
        </button>
        <button
          type="button"
          className="btn btn--small"
          onClick={() => onQuickAction('experiment')}
        >
          试一下温度
        </button>
        {generating ? (
          <span className="ask-box__status" role="status">
            本地示例生成中…
          </span>
        ) : null}
      </div>

      {localHint ? (
        <p className="ask-box__hint muted" role="status">
          {localHint}
        </p>
      ) : null}
      {notice ? (
        <p className="ask-box__hint" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
