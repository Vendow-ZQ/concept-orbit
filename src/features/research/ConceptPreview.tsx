// 概念预览面板：摘要 / 关系（一跳局部图 + 关系列表）/ 在哪用过；切换标签不触发路由与滚动

import { useEffect, useMemo, useState } from 'react';
import {
  STORE_CHANGED_EVENT,
  type Concept,
  type Evidence,
  type Id,
  type Relation,
  type ResearchPage,
  type Source,
  type Store,
} from '../../contracts';
import { LocalGraph, RelationList } from './graphBridge';
import { useResolvedStore } from './storeBridge';

export type ConceptTab = 'summary' | 'relations' | 'usages';

export interface ConceptPreviewProps {
  conceptId: Id;
  store?: Store;
  onOpenEvidence?: (evidenceId: Id) => void;
  onOpenConceptPage?: (conceptId: Id) => void;
  onOpenResearch?: (pageId: Id) => void;
  onReturn?: () => void;
  initialTab?: ConceptTab;
}

const TABS: Array<{ id: ConceptTab; label: string }> = [
  { id: 'summary', label: '摘要' },
  { id: 'relations', label: '关系' },
  { id: 'usages', label: '在哪用过' },
];

function mentionsConcept(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  return terms.some((term) => lower.includes(term));
}

export function ConceptPreview({
  conceptId,
  store: storeOverride,
  onOpenEvidence,
  onOpenConceptPage,
  onOpenResearch,
  onReturn,
  initialTab = 'summary',
}: ConceptPreviewProps) {
  const { store, ready } = useResolvedStore(storeOverride);
  const [focusConceptId, setFocusConceptId] = useState<Id>(conceptId);
  const [history, setHistory] = useState<Id[]>([]);
  const [tab, setTab] = useState<ConceptTab>(initialTab);
  const [graphExpanded, setGraphExpanded] = useState(false);

  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [pages, setPages] = useState<ResearchPage[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [evidences, setEvidences] = useState<Evidence[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setFocusConceptId(conceptId);
    setHistory([]);
    setGraphExpanded(false);
    setTab(initialTab);
  }, [conceptId, initialTab]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    const load = async () => {
      try {
        const [nextConcepts, nextRelations, nextPages, nextSources, nextEvidences] =
          await Promise.all([
            store.getConcepts(),
            store.getRelations(),
            store.getPages(),
            store.getSources(),
            store.getEvidence(),
          ]);
        if (cancelled) return;
        setConcepts(nextConcepts);
        setRelations(nextRelations);
        setPages(nextPages);
        setSources(nextSources);
        setEvidences(nextEvidences);
        setLoadError(null);
        setLoaded(true);
      } catch (error) {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : String(error));
        setLoaded(true);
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
  }, [store, ready]);

  const concept = concepts.find((item) => item.id === focusConceptId);

  const neighborEdges = useMemo(
    () =>
      relations.filter(
        (relation) => relation.from === focusConceptId || relation.to === focusConceptId
      ),
    [relations, focusConceptId]
  );

  const terms = useMemo(() => {
    if (!concept) return [];
    return [concept.name, ...concept.aliases].map((term) => term.toLowerCase()).filter(Boolean);
  }, [concept]);

  const usagePages = useMemo(() => {
    if (!concept) return [];
    return pages.filter((page) =>
      page.blocks.some(
        (block) =>
          (block.kind === 'conceptEmbed' && block.conceptId === concept.id) ||
          ((block.kind === 'paragraph' || block.kind === 'note') &&
            mentionsConcept(block.text, terms))
      )
    );
  }, [pages, concept, terms]);

  const usageEvidences = useMemo(() => {
    if (!concept) return [];
    return evidences.filter((evidence) => {
      if (mentionsConcept(evidence.quote, terms)) return true;
      const source = sources.find((item) => item.id === evidence.sourceId);
      const segment = source?.segments.find((item) => item.id === evidence.segmentId);
      return segment ? mentionsConcept(segment.text, terms) : false;
    });
  }, [evidences, sources, concept, terms]);

  const switchConcept = (nextId: Id) => {
    if (nextId === focusConceptId) return;
    setHistory((prev) => [...prev, focusConceptId]);
    setFocusConceptId(nextId);
  };

  const backConcept = () => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setFocusConceptId(next);
      return prev.slice(0, -1);
    });
  };

  const returnButton = (
    <div className="panel-actions">
      <button type="button" className="btn" onClick={() => onReturn?.()}>
        返回正文
      </button>
    </div>
  );

  if (!loaded && !loadError) {
    return (
      <div className="concept-preview" role="status">
        <p className="muted">加载中…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="concept-preview">
        <p className="error-text" role="alert">
          加载概念失败：{loadError}
        </p>
        {returnButton}
      </div>
    );
  }

  if (!concept) {
    return (
      <div className="concept-preview concept-preview--missing" data-testid="concept-missing">
        <p className="error-text" role="status">
          未找到概念
        </p>
        <p className="muted">
          暂无该概念的 Wiki 内容（<span className="mono">{focusConceptId}</span>），可返回正文或稍后补充。
        </p>
        {returnButton}
      </div>
    );
  }

  return (
    <div className="concept-preview" data-testid="concept-preview">
      <header className="concept-preview__header">
        <h3>{concept.name}</h3>
        {concept.aliases.length > 0 ? (
          <p className="muted concept-preview__aliases">别名：{concept.aliases.join('、')}</p>
        ) : null}
        <p className="muted concept-preview__meta">
          Wiki 修订 {concept.wiki.revision} · 更新者 {concept.wiki.updatedBy}
        </p>
        {onOpenConceptPage ? (
          <button
            type="button"
            className="btn btn--small"
            onClick={() => onOpenConceptPage(concept.id)}
          >
            打开完整概念页
          </button>
        ) : null}
      </header>

      <div className="concept-tabs" role="tablist" aria-label="概念预览视图">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`concept-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`concept-panel-${item.id}`}
            className={`concept-tab${tab === item.id ? ' concept-tab--active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'summary' ? (
        <div
          className="concept-panel"
          role="tabpanel"
          id="concept-panel-summary"
          aria-labelledby="concept-tab-summary"
        >
          <p className="concept-summary__text">{concept.wiki.summary}</p>
          <div className="concept-summary__actions">
            <button
              type="button"
              className="btn btn--small"
              onClick={() => {
                setTab('relations');
                setGraphExpanded(true);
              }}
            >
              查看关系与局部图
            </button>
          </div>
          <div className="concept-sections">
            {concept.wiki.sections.map((section) => (
              <section key={section.heading} className="concept-section">
                <h4>{section.heading}</h4>
                <p>{section.body}</p>
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'relations' ? (
        <div
          className="concept-panel"
          role="tabpanel"
          id="concept-panel-relations"
          aria-labelledby="concept-tab-relations"
        >
          <div className="concept-relations__actions">
            {history.length > 0 ? (
              <button type="button" className="btn btn--small" onClick={backConcept}>
                返回上一个概念
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn--small"
              aria-expanded={graphExpanded}
              onClick={() => setGraphExpanded((value) => !value)}
            >
              {graphExpanded ? '收起局部图' : '展开局部图'}
            </button>
          </div>
          {neighborEdges.length === 0 ? (
            <p className="muted">暂无关系</p>
          ) : null}
          {graphExpanded ? (
            <div className="concept-graph" data-testid="local-graph-region">
              <LocalGraph
                conceptId={focusConceptId}
                store={store}
                onOpenConcept={switchConcept}
                onOpenEvidence={(evidenceId) => onOpenEvidence?.(evidenceId)}
              />
            </div>
          ) : null}
          <div className="concept-relation-list" data-testid="relation-list-region">
            <RelationList
              conceptId={focusConceptId}
              store={store}
              onOpenConcept={switchConcept}
              onOpenEvidence={(evidenceId) => onOpenEvidence?.(evidenceId)}
            />
          </div>
        </div>
      ) : null}

      {tab === 'usages' ? (
        <div
          className="concept-panel"
          role="tabpanel"
          id="concept-panel-usages"
          aria-labelledby="concept-tab-usages"
        >
          {usagePages.length === 0 && usageEvidences.length === 0 ? (
            <p className="muted">暂无使用记录</p>
          ) : null}
          {usagePages.length > 0 ? (
            <section className="concept-usage-group">
              <h4>研究页</h4>
              <ul className="concept-usage-list">
                {usagePages.map((page) => (
                  <li key={page.id}>
                    <button
                      type="button"
                      className="btn btn--small"
                      onClick={() => onOpenResearch?.(page.id)}
                    >
                      {page.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {usageEvidences.length > 0 ? (
            <section className="concept-usage-group">
              <h4>原文证据</h4>
              <ul className="concept-usage-list">
                {usageEvidences.map((evidence) => {
                  const source = sources.find((item) => item.id === evidence.sourceId);
                  const text = evidence.quote.length > 32 ? `${evidence.quote.slice(0, 32)}…` : evidence.quote;
                  return (
                    <li key={evidence.id}>
                      <button
                        type="button"
                        className="citation"
                        title={evidence.quote}
                        onClick={() => onOpenEvidence?.(evidence.id)}
                      >
                        {source ? `${source.course} · ${text}` : evidence.id}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {returnButton}
    </div>
  );
}
