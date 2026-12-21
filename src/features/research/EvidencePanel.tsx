// 旁证面板：显示来源标题、课程版本、摘录高亮、原文位置；找不到时降级提示「来源缺失，请补充」

import { useEffect, useState } from 'react';
import { STORE_CHANGED_EVENT, type Id, type Store } from '../../contracts';
import { resolveEvidenceView, splitHighlight, type EvidenceView } from './evidence';
import { useResolvedStore } from './storeBridge';

export interface EvidencePanelProps {
  evidenceId: Id;
  store?: Store;
  onReturn?: () => void;
}

type PanelState =
  | { status: 'loading' }
  | { status: 'ready'; view: EvidenceView }
  | { status: 'error'; message: string };

export function EvidencePanel({ evidenceId, store: storeOverride, onReturn }: EvidencePanelProps) {
  const { store, ready } = useResolvedStore(storeOverride);
  const [state, setState] = useState<PanelState>({ status: 'loading' });

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setState({ status: 'loading' });

    const load = async () => {
      try {
        const [evidence, sources] = await Promise.all([
          store.getEvidenceById(evidenceId),
          store.getSources(),
        ]);
        if (cancelled) return;
        setState({ status: 'ready', view: resolveEvidenceView(evidence, sources) });
      } catch (error) {
        if (cancelled) return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    };

    void load();
    const onChange = () => {
      void load();
    };
    window.addEventListener(STORE_CHANGED_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(STORE_CHANGED_EVENT, onChange);
    };
  }, [store, ready, evidenceId]);

  const returnButton = (
    <div className="panel-actions">
      <button type="button" className="btn" onClick={() => onReturn?.()}>
        返回正文
      </button>
    </div>
  );

  if (state.status === 'loading') {
    return (
      <div className="evidence-panel" role="status">
        <p className="muted">加载中…</p>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="evidence-panel">
        <p className="error-text" role="alert">
          加载引文失败：{state.message}
        </p>
        {returnButton}
      </div>
    );
  }

  const { view } = state;

  if (view.status === 'missing') {
    return (
      <div className="evidence-panel evidence-panel--missing" data-testid="evidence-missing">
        <p className="error-text" role="status">
          来源缺失，请补充
        </p>
        <p className="muted">
          无法定位引文 <span className="mono">{evidenceId}</span>：{view.reason}。
        </p>
        <p className="muted">可以到「资料」补充来源，或继续阅读正文。</p>
        {returnButton}
      </div>
    );
  }

  const { evidence, source, segment } = view;
  const highlight = splitHighlight(segment.text, evidence.quote);

  return (
    <div className="evidence-panel" data-testid="evidence-panel">
      <header className="evidence-panel__header">
        <p className="evidence-panel__eyebrow muted">来源</p>
        <h3>{source.title}</h3>
        <p className="evidence-panel__meta">
          <span className="badge">{source.course}</span>
          {source.version ? <span className="muted">课程版本：{source.version}</span> : null}
        </p>
      </header>

      <section className="evidence-panel__location" aria-label="原文位置">
        <p className="evidence-panel__eyebrow muted">原文位置</p>
        <p className="evidence-panel__segment-label">{segment.label}</p>
      </section>

      <section className="evidence-panel__excerpt" aria-label="原文摘录">
        <p className="evidence-panel__eyebrow muted">摘录高亮</p>
        {highlight.found ? (
          <p className="evidence-excerpt">
            {highlight.before}
            <mark className="evidence-highlight" data-testid="evidence-highlight">
              {highlight.match}
            </mark>
            {highlight.after}
          </p>
        ) : (
          <>
            <p className="evidence-excerpt">{segment.text}</p>
            <p className="evidence-quote-fallback">
              <mark className="evidence-highlight" data-testid="evidence-highlight">
                {evidence.quote}
              </mark>
            </p>
            <p className="muted">摘录与原文段落不完全连续，已单独标出引文。</p>
          </>
        )}
      </section>

      {source.url ? (
        <p className="evidence-panel__link">
          <a href={source.url} target="_blank" rel="noreferrer">
            打开官方出处
          </a>
        </p>
      ) : null}

      <p className="muted mono evidence-panel__id">evidenceId: {evidence.id}</p>
      {returnButton}
    </div>
  );
}
