// 概念 Wiki 页：展示摘要、分节、别名与来源证据；可展开局部图 + 关系列表；
// 「在哪用过」可点回原文；支持编辑自己的解释并写回 Wiki（updatedBy: 'user'）。

import { useEffect, useMemo, useState } from 'react';
import { usePanel, type ChangeSet, type Concept, type Evidence, type Id, type Relation, type ResearchPage, type Source, type Store, type WikiSection } from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { findMentions } from './aliasMatch';
import { ChangePreview } from './ChangePreview';
import { GraphPanel } from './graphBridge';
import { ImportDialog } from './ImportDialog';
import { ImportPreview } from './ImportPreview';
import { WikiStoreBoundary, WikiStoreProvider, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface WikiViewProps {
  store?: Store;
  ready?: boolean;
  conceptId: Id;
}

interface WikiData {
  concept?: Concept;
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  sources: Source[];
  changeSets: ChangeSet[];
  pages: ResearchPage[];
}

const UPDATED_BY_LABEL: Record<Concept['wiki']['updatedBy'], string> = {
  seed: '种子',
  user: '我（用户）',
  model: '模型草稿',
};

function formatTime(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  } catch {
    return iso;
  }
}

function WikiEvidencePanel({
  evidenceId,
  store,
  onClose,
}: {
  evidenceId: Id;
  store: Store;
  onClose: () => void;
}) {
  const query = useStoreQuery(
    async () => {
      const evidence = await store.getEvidenceById(evidenceId);
      const sources = await store.getSources();
      const source = evidence ? sources.find((item) => item.id === evidence.sourceId) : undefined;
      const segment = source?.segments.find((item) => item.id === evidence?.segmentId);
      return { evidence, source, segment };
    },
    [store, evidenceId],
    {
      evidence: undefined as Evidence | undefined,
      source: undefined as Source | undefined,
      segment: undefined as Source['segments'][number] | undefined,
    }
  );

  if (query.loading) {
    return <p className="wiki-muted">正在读取旁证…</p>;
  }
  if (!query.data.evidence || !query.data.source || !query.data.segment) {
    return (
      <div className="wiki-evidence-panel">
        <p className="wiki-error">来源缺失，请补充来源或重新导入原文。</p>
        <p className="wiki-muted wiki-small mono">evidenceId: {evidenceId}</p>
        <button type="button" className="wiki-btn" onClick={onClose}>
          关闭
        </button>
      </div>
    );
  }

  const { evidence, source, segment } = query.data;
  const at = segment.text.indexOf(evidence.quote);
  const before = at >= 0 ? segment.text.slice(0, at) : segment.text;
  const quote = at >= 0 ? evidence.quote : '';
  const after = at >= 0 ? segment.text.slice(at + evidence.quote.length) : '';

  return (
    <div className="wiki-evidence-panel">
      <p className="wiki-small">
        <strong>{source.title}</strong>
      </p>
      <p className="wiki-muted wiki-small">
        {source.course}
        {source.version ? ` · ${source.version}` : ''} · {segment.label}
      </p>
      {source.url ? (
        <p className="wiki-small">
          <a href={source.url} target="_blank" rel="noreferrer">
            打开原始出处
          </a>
        </p>
      ) : null}
      <blockquote className="wiki-evidence-quote">
        {quote ? (
          <>
            {before}
            <mark>{quote}</mark>
            {after}
          </>
        ) : (
          <>
            <mark>{evidence.quote}</mark>
            <span className="wiki-error"> （引文未能定位到原文片段）</span>
          </>
        )}
      </blockquote>
      <button type="button" className="wiki-btn" onClick={onClose}>
        返回
      </button>
    </div>
  );
}

function WikiPanelHost() {
  const { store, ready } = useWikiStore();
  const { changePreviewRequest, evidenceRequest } = useNavigation();
  const { openPanel, closePanel } = usePanel();
  const previewId = changePreviewRequest?.changeSetId;
  const evidenceId = evidenceRequest?.from === 'wiki' ? evidenceRequest.evidenceId : undefined;

  useEffect(() => {
    if (!ready || !previewId) return;
    openPanel({
      title: '更新预览',
      content: (
        <ChangePreview changeSetId={previewId} store={store} onClose={closePanel} />
      ),
    });
  }, [ready, previewId, store, openPanel, closePanel]);

  useEffect(() => {
    if (!ready || !evidenceId) return;
    openPanel({
      title: '旁证',
      content: (
        <WikiStoreProvider store={store} ready={ready}>
          <WikiEvidencePanel evidenceId={evidenceId} store={store} onClose={closePanel} />
        </WikiStoreProvider>
      ),
    });
  }, [ready, evidenceId, store, openPanel, closePanel]);

  return null;
}

function WikiViewInner({ conceptId }: WikiViewProps) {
  const { store, ready } = useWikiStore();
  const { openConcept, openResearch, openSources, openEvidence, openChangePreview } =
    useNavigation();

  const query = useStoreQuery<WikiData>(
    async () => {
      const [concept, concepts, relations, evidences, sources, changeSets, pages] = await Promise.all([
        store.getConcept(conceptId),
        store.getConcepts(),
        store.getRelations(),
        store.getEvidence(),
        store.getSources(),
        store.getChangeSets(),
        store.getPages(),
      ]);
      return { concept, concepts, relations, evidences, sources, changeSets, pages };
    },
    [store, conceptId],
    {
      concept: undefined,
      concepts: [],
      relations: [],
      evidences: [],
      sources: [],
      changeSets: [],
      pages: [],
    }
  );

  const [showRelations, setShowRelations] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<Source | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftSections, setDraftSections] = useState<WikiSection[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { concept, relations, evidences, sources, changeSets, pages } = query.data;

  useEffect(() => {
    setEditing(false);
    setStatusMessage(null);
  }, [conceptId]);

  const evidenceById = useMemo(() => {
    const map = new Map<Id, Evidence>();
    for (const evidence of evidences) map.set(evidence.id, evidence);
    for (const changeSet of changeSets) {
      for (const evidence of changeSet.newEvidence) {
        if (!map.has(evidence.id)) map.set(evidence.id, evidence);
      }
    }
    return map;
  }, [evidences, changeSets]);

  const sourceSegment = useMemo(() => {
    const map = new Map<Id, { source: Source; label: string }>();
    for (const source of sources) {
      for (const segment of source.segments) {
        map.set(segment.id, { source, label: segment.label });
      }
    }
    return map;
  }, [sources]);

  const conceptEvidence = useMemo(() => {
    if (!concept) return [] as Evidence[];
    const ids: Id[] = [];
    const add = (id: Id): void => {
      if (!ids.includes(id)) ids.push(id);
    };
    for (const relation of relations) {
      if (relation.from !== concept.id && relation.to !== concept.id) continue;
      for (const evidenceId of relation.evidenceIds) add(evidenceId);
    }
    for (const changeSet of changeSets) {
      if (changeSet.conceptId !== concept.id || changeSet.status !== 'confirmed') continue;
      for (const evidence of changeSet.newEvidence) add(evidence.id);
    }
    return ids
      .map((id) => evidenceById.get(id))
      .filter((evidence): evidence is Evidence => Boolean(evidence));
  }, [concept, relations, changeSets, evidenceById]);

  const usedInPages = useMemo(() => {
    if (!concept) return [] as ResearchPage[];
    const terms = [concept.name, ...concept.aliases]
      .map((term) => term.normalize('NFKC').toLowerCase().replace(/\s+/gu, ''))
      .filter(Boolean);
    return pages.filter((page) =>
      page.blocks.some((block) => {
        if (block.kind === 'conceptEmbed') return block.conceptId === concept.id;
        const text =
          block.kind === 'paragraph' || block.kind === 'note'
            ? block.text
            : block.kind === 'exercise'
              ? `${block.question} ${block.explanation}`
              : block.kind === 'compare'
                ? `${block.title} ${block.rows.map((row) => `${row.left} ${row.right}`).join(' ')}`
                : block.kind === 'experiment'
                  ? `${block.title} ${block.observation ?? ''}`
                  : '';
        const normalized = text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
        return terms.some((term) => normalized.includes(term));
      })
    );
  }, [concept, pages]);

  const usedInMentions = useMemo(() => {
    if (!concept) return [] as Array<{ source: Source; segment: Source['segments'][number]; count: number }>;
    const result: Array<{ source: Source; segment: Source['segments'][number]; count: number }> = [];
    for (const source of sources) {
      for (const segment of source.segments) {
        const mentions = findMentions(segment.text, [concept]);
        if (mentions.length > 0) result.push({ source, segment, count: mentions.length });
      }
    }
    return result;
  }, [concept, sources]);

  if (!ready || (query.loading && !concept)) {
    return (
      <div className="wiki-view wiki-view--state">
        <p className="wiki-muted">加载概念中…</p>
      </div>
    );
  }

  if (!concept) {
    return (
      <div className="wiki-view wiki-view--state">
        <h1>未找到概念</h1>
        <p className="wiki-muted">
          概念 ID：<span className="mono">{conceptId}</span>
        </p>
        <p>
          <a className="wiki-btn wiki-btn--primary" href="#/concept/softmax">
            打开 Softmax
          </a>
        </p>
      </div>
    );
  }

  const startEditing = (): void => {
    setDraftSummary(concept.wiki.summary);
    setDraftSections(concept.wiki.sections.map((section) => ({ ...section })));
    setSaveError(null);
    setStatusMessage(null);
    setEditing(true);
  };

  const saveExplanation = async (): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      const sections = draftSections
        .map((section) => ({ heading: section.heading.trim() || '我的解释', body: section.body.trim() }))
        .filter((section) => section.body.length > 0);
      const nextConcept: Concept = {
        ...concept,
        wiki: {
          ...concept.wiki,
          summary: draftSummary.trim(),
          sections,
          revision: concept.wiki.revision + 1,
          updatedAt: new Date().toISOString(),
          updatedBy: 'user',
        },
      };
      await store.putConcept(nextConcept);
      setEditing(false);
      setStatusMessage('已保存你的解释到 Wiki（updatedBy: user）。');
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="wiki-view">
      <WikiPanelHost />

      <header className="wiki-header">
        <div className="wiki-header__top">
          <div>
            <p className="wiki-eyebrow">概念 Wiki</p>
            <h1>{concept.name}</h1>
          </div>
          <div className="wiki-header__actions">
            <button type="button" className="wiki-btn" onClick={() => setImportOpen(true)}>
              导入资料
            </button>
            {!editing ? (
              <button type="button" className="wiki-btn" onClick={startEditing}>
                编辑我的解释
              </button>
            ) : null}
            <button
              type="button"
              className="wiki-btn wiki-btn--primary"
              aria-expanded={showRelations}
              onClick={() => setShowRelations((value) => !value)}
            >
              {showRelations ? '收起关系' : '查看关系'}
            </button>
          </div>
        </div>

        {concept.aliases.length > 0 ? (
          <div className="wiki-aliases">
            <span className="wiki-muted wiki-small">别名：</span>
            {concept.aliases.map((alias) => (
              <span key={alias} className="wiki-chip">
                {alias}
              </span>
            ))}
          </div>
        ) : null}
        <p className="wiki-muted wiki-small">
          修订 v{concept.wiki.revision} · 更新者：{UPDATED_BY_LABEL[concept.wiki.updatedBy]} ·{' '}
          {formatTime(concept.wiki.updatedAt)}
        </p>
        {statusMessage ? (
          <p className="wiki-success" role="status">
            {statusMessage}
          </p>
        ) : null}
      </header>

      {editing ? (
        <section className="wiki-card wiki-editor">
          <h2>编辑我的解释</h2>
          <label className="wiki-field">
            <span>摘要</span>
            <textarea
              className="wiki-textarea"
              rows={3}
              value={draftSummary}
              onChange={(event) => setDraftSummary(event.target.value)}
            />
          </label>
          {draftSections.map((section, index) => (
            <div key={index} className="wiki-editor__section">
              <input
                className="wiki-input"
                type="text"
                aria-label="段落标题"
                value={section.heading}
                onChange={(event) =>
                  setDraftSections((previous) =>
                    previous.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, heading: event.target.value } : item
                    )
                  )
                }
              />
              <textarea
                className="wiki-textarea"
                rows={4}
                aria-label="段落正文"
                value={section.body}
                onChange={(event) =>
                  setDraftSections((previous) =>
                    previous.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, body: event.target.value } : item
                    )
                  )
                }
              />
              <button
                type="button"
                className="wiki-link-btn"
                onClick={() =>
                  setDraftSections((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
                }
              >
                移除这一段
              </button>
            </div>
          ))}
          <div className="wiki-editor__actions">
            <button
              type="button"
              className="wiki-btn"
              onClick={() => {
                const hasMine = draftSections.some((section) => section.heading === '我的解释');
                setDraftSections((previous) => [
                  ...previous,
                  { heading: hasMine ? `我的解释 ${previous.length + 1}` : '我的解释', body: '' },
                ]);
              }}
            >
              添加我的解释
            </button>
            <span className="wiki-spacer" />
            <button type="button" className="wiki-btn" onClick={() => setEditing(false)} disabled={saving}>
              取消
            </button>
            <button
              type="button"
              className="wiki-btn wiki-btn--primary"
              onClick={() => void saveExplanation()}
              disabled={saving}
            >
              {saving ? '保存中…' : '保存到 Wiki'}
            </button>
          </div>
          {saveError ? (
            <p className="wiki-error" role="alert">
              {saveError}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="wiki-card">
        <h2>摘要</h2>
        <p className="wiki-summary">{concept.wiki.summary || '（暂无摘要）'}</p>
      </section>

      <section className="wiki-card">
        <h2>概念解释</h2>
        {concept.wiki.sections.length === 0 ? (
          <p className="wiki-muted">还没有分节解释，可编辑补充你的解释。</p>
        ) : (
          concept.wiki.sections.map((section) => (
            <div key={section.heading} className="wiki-section-block">
              <h3>{section.heading}</h3>
              <p>{section.body}</p>
            </div>
          ))
        )}
      </section>

      {showRelations ? (
        <section className="wiki-card">
          <h2>关系视图</h2>
          <p className="wiki-muted wiki-small">
            当前概念与一跳邻居；点击节点继续探索，点击边或证据回到原文摘录。
          </p>
          <GraphPanel
            conceptId={concept.id}
            onOpenConcept={(nextId) => openConcept(nextId)}
            onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
          />
        </section>
      ) : null}

      <section className="wiki-card">
        <h2>来源证据（{conceptEvidence.length}）</h2>
        {conceptEvidence.length === 0 ? (
          <p className="wiki-muted">暂无来源证据。</p>
        ) : (
          <ul className="wiki-evidence-list">
            {conceptEvidence.map((evidence) => {
              const info = sourceSegment.get(evidence.segmentId);
              return (
                <li key={evidence.id} className="wiki-evidence-item">
                  <p className="wiki-muted wiki-small">
                    {info ? `${info.source.title} · ${info.label}` : `来源片段 ${evidence.segmentId}`}
                  </p>
                  <blockquote className="wiki-quote">{evidence.quote}</blockquote>
                  <button
                    type="button"
                    className="wiki-btn wiki-btn--small"
                    onClick={() => openEvidence(evidence.id, 'wiki')}
                  >
                    查看原文
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="wiki-card">
        <h2>在哪用过</h2>
        {usedInPages.length === 0 && conceptEvidence.length === 0 && usedInMentions.length === 0 ? (
          <p className="wiki-muted">还没有研究页或资料引用这个概念。</p>
        ) : (
          <ul className="wiki-used-list">
            {usedInPages.map((page) => (
              <li key={`page-${page.id}`} className="wiki-used-item">
                <span className="badge">研究页</span>
                <button
                  type="button"
                  className="wiki-link-btn"
                  onClick={() => openResearch(page.id)}
                >
                  {page.title}
                </button>
              </li>
            ))}
            {conceptEvidence.map((evidence) => {
              const info = sourceSegment.get(evidence.segmentId);
              return (
                <li key={`evidence-${evidence.id}`} className="wiki-used-item">
                  <span className="badge">证据</span>
                  <button
                    type="button"
                    className="wiki-link-btn"
                    onClick={() => openEvidence(evidence.id, 'wiki')}
                  >
                    {info ? `${info.source.title} · ${info.label}` : evidence.id}
                  </button>
                  <span className="wiki-muted wiki-small">
                    「{evidence.quote.slice(0, 36)}
                    {evidence.quote.length > 36 ? '…' : ''}」
                  </span>
                </li>
              );
            })}
            {usedInMentions
              .filter(
                ({ segment }) =>
                  !conceptEvidence.some((evidence) => evidence.segmentId === segment.id)
              )
              .slice(0, 6)
              .map(({ source, segment, count }) => (
                <li key={`mention-${segment.id}`} className="wiki-used-item">
                  <span className="badge">资料提及 ×{count}</span>
                  <button type="button" className="wiki-link-btn" onClick={() => openSources()}>
                    {source.title} · {segment.label}
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>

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
          onOpenChangePreview={(changeSet) => {
            setPreviewSource(undefined);
            openChangePreview(changeSet.id);
          }}
        />
      ) : null}
    </article>
  );
}

export function WikiView(props: WikiViewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <WikiViewInner {...props} />
    </WikiStoreBoundary>
  );
}
