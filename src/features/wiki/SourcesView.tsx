// 资料视图：列出全部来源（含导入原文），支持导入与预览关联；取消导入后原文仍在此可见。

import { useState } from 'react';
import type { Source, Store } from '../../contracts';
import { ImportDialog } from './ImportDialog';
import { ImportPreview } from './ImportPreview';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface SourcesViewProps {
  store?: Store;
  ready?: boolean;
}

function SourcesViewInner() {
  const { store } = useWikiStore();
  const query = useStoreQuery<Source[]>(() => store.getSources(), [store], []);
  const [importOpen, setImportOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<Source | undefined>(undefined);

  return (
    <div className="wiki-sources-view">
      <header className="wiki-header">
        <div className="wiki-header__top">
          <div>
            <p className="wiki-eyebrow">资料</p>
            <h1>全部资料</h1>
          </div>
          <div className="wiki-header__actions">
            <button type="button" className="wiki-btn wiki-btn--primary" onClick={() => setImportOpen(true)}>
              导入资料
            </button>
          </div>
        </div>
        <p className="wiki-muted wiki-small">
          种子资料与用户导入的原文独立保存；取消导入预览不会删除已保存的原文。
        </p>
      </header>

      {query.loading && query.data.length === 0 ? (
        <p className="wiki-muted">加载资料中…</p>
      ) : (
        <ul className="wiki-source-list">
          {query.data.map((source) => (
            <li key={source.id} className="wiki-card wiki-source-card">
              <div className="wiki-source-card__meta">
                <span className="badge">{source.course}</span>
                {source.id.startsWith('src-import-') ? (
                  <span className="badge">已导入</span>
                ) : null}
                <span className="mono wiki-small">{source.id}</span>
              </div>
              <h2>{source.title}</h2>
              {source.url ? (
                <p className="wiki-small">
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.url}
                  </a>
                </p>
              ) : null}
              <ul className="wiki-segment-list">
                {source.segments.map((segment) => (
                  <li key={segment.id}>
                    <p className="wiki-small">
                      <strong>{segment.label}</strong>
                    </p>
                    <p className="wiki-segment-text">{segment.text}</p>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {importOpen ? (
        <ImportDialog
          store={store}
          onClose={() => setImportOpen(false)}
          onSaved={(source) => {
            setImportOpen(false);
            setPreviewSource(source);
          }}
        />
      ) : null}

      {previewSource ? (
        <ImportPreview
          store={store}
          source={previewSource}
          onClose={() => setPreviewSource(undefined)}
        />
      ) : null}
    </div>
  );
}

export function SourcesView(props: SourcesViewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <SourcesViewInner />
    </WikiStoreBoundary>
  );
}
