// 概念 Wiki 页：Notion 风格词条（富文本 / LaTeX / 表格 / 图片 / 视频 / Notebook / Intelligent UI）
// + 右侧资源栏（本地文件、网络链接、GitHub 引用、相关概念）+ 原有导入、编辑、关系与证据链路。

import { useEffect, useMemo, useState } from 'react';
import {
  usePanel,
  type ChangeSet,
  type Concept,
  type ConceptGroup,
  type Evidence,
  type Id,
  type Relation,
  type ResearchPage,
  type Source,
  type Store,
  type WikiSection,
} from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { findMentions } from './aliasMatch';
import { ChangePreview } from './ChangePreview';
import { ConceptRail } from './ConceptRail';
import { GraphPanel } from './graphBridge';
import { ImportDialog } from './ImportDialog';
import { ImportPreview } from './ImportPreview';
import { WikiBlocks } from './rich/WikiBlocks';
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

const GROUP_LABEL: Record<ConceptGroup, string> = {
  foundation: '基础概念',
  attention: '注意力机制',
  architecture: 'Transformer 架构',
  generation: '生成与解码',
  training: '训练目标',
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
      content: <ChangePreview changeSetId={previewId} store={store} onClose={closePanel} />,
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
  const {
    openConcept,
    openGraph,
    openResearch,
    openSources,
    openEvidence,
    openChangePreview,
  } = useNavigation();

  const query = useStoreQuery<WikiData>(
    async () => {
      const [concept, concepts, relations, evidences, sources, changeSets, pages] =
        await Promise.all([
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

  const { concept, concepts, relations, evidences, sources, changeSets, pages } = query.data;

  useEffect(() => {
    setEditing(false);
    setStatusMessage(null);
    setShowRelations(false);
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
    if (!concept)
      return [] as Array<{ source: Source; segment: Source['segments'][number]; count: number }>;
    const result: Array<{ source: Source; segment: Source['segments'][number]; count: number }> =
      [];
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
          <a className="wiki-btn wiki-btn--primary" href="#/graph">
            打开知识图谱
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
        .map((section) => {
          const next: WikiSection = {
            heading: section.heading.trim() || '我的解释',
            body: section.body.trim(),
          };
          if (section.blocks && section.blocks.length > 0) next.blocks = section.blocks;
          return next;
        })
        .filter((section) => section.body.length > 0 || (section.blocks?.length ?? 0) > 0);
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
    <article className="wiki-view wiki-view--notion">
      <WikiPanelHost />

      <div className="wiki-notion-layout">
        <div className="wiki-notion-main">
          <header className="wiki-hero">
            <div className="wiki-hero__top">
              <nav className="wiki-breadcrumb" aria-label="面包屑">
                <a href="#/graph">知识图谱</a>
                <span aria-hidden="true">/</span>
                <span>{concept.group ? GROUP_LABEL[concept.group] : '概念'}</span>
              </nav>
              <div className="wiki-header__actions">
                <button type="button" className="wiki-btn" onClick={() => openGraph()}>
                  知识图谱
                </button>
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

            <div className="wiki-hero__title">
              <span className={`wiki-hero__icon wiki-hero__icon--${concept.group ?? 'foundation'}`}>
                {concept.icon ?? concept.name.slice(0, 1)}
              </span>
              <div>
                <p className="wiki-eyebrow">概念词条 · {concept.wiki.sections.length} 个分节</p>
                <h1>{concept.name}</h1>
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
                  {section.blocks && section.blocks.length > 0 ? (
                    <p className="wiki-muted wiki-small">
                      该分节包含 {section.blocks.length} 个富内容块（公式 / 代码 / 图表等），编辑正文不会覆盖它们。
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="wiki-link-btn"
                    onClick={() =>
                      setDraftSections((previous) =>
                        previous.filter((_, itemIndex) => itemIndex !== index)
                      )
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
                      {
                        heading: hasMine ? `我的解释 ${previous.length + 1}` : '我的解释',
                        body: '',
                      },
                    ]);
                  }}
                >
                  添加我的解释
                </button>
                <span className="wiki-spacer" />
                <button
                  type="button"
                  className="wiki-btn"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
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

          <section className="wiki-doc-section wiki-summary-block" id="wiki-doc-summary">
            <p className="wiki-summary">{concept.wiki.summary || '（暂无摘要）'}</p>
          </section>

          <div className="wiki-doc">
            {concept.wiki.sections.map((section, index) => (
              <section
                key={`${section.heading}-${index}`}
                id={`wiki-doc-${index}`}
                className="wiki-doc-section"
              >
                <h3>{section.heading}</h3>
                {section.body ? <p className="wiki-section-body">{section.body}</p> : null}
                {section.blocks && section.blocks.length > 0 ? (
                  <WikiBlocks
                    blocks={section.blocks}
                    concepts={concepts}
                    onOpenConcept={(nextId) => openConcept(nextId)}
                  />
                ) : null}
              </section>
            ))}
          </div>

          {showRelations ? (
            <section className="wiki-card wiki-relations-card">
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

          <section className="wiki-doc-section" id="wiki-doc-evidence">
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
                        {info
                          ? `${info.source.title} · ${info.label}`
                          : `来源片段 ${evidence.segmentId}`}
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

          <section className="wiki-doc-section" id="wiki-doc-used">
            <h2>在哪用过</h2>
            {usedInPages.length === 0 &&
            conceptEvidence.length === 0 &&
            usedInMentions.length === 0 ? (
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
                      <button
                        type="button"
                        className="wiki-link-btn"
                        onClick={() => openSources()}
                      >
                        {source.title} · {segment.label}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>

        <ConceptRail
          concept={concept}
          concepts={concepts}
          relations={relations}
          evidences={conceptEvidence}
          onOpenConcept={(nextId) => openConcept(nextId)}
          onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
          onOpenSources={() => openSources()}
        />
      </div>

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
