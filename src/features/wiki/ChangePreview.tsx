// 变更预览：对比已有解释与拟新增的 Wiki 正文、证据和关系；
// 可逐条编辑、采纳或关闭，确认时调用 store.commitChangeSet 原子提交，失败保留预览可重试。

import { useEffect, useMemo, useState } from 'react';
import type {
  ChangeSet,
  Concept,
  Evidence,
  Id,
  PendingRelation,
  RelationKind,
  Source,
  Store,
  WikiPatch,
} from '../../contracts';
import {
  confirmChangeSet,
  discardChangeSet,
  findExistingRelation,
  rebuildChangeSet,
  type ConfirmResult,
} from './changeset';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface ChangePreviewProps {
  store?: Store;
  ready?: boolean;
  changeSetId?: Id;
  changeSet?: ChangeSet;
  onClose?: () => void;
  onApplied?: (result: ConfirmResult) => void;
  onDiscarded?: (changeSet: ChangeSet) => void;
}

interface DraftSection {
  key: string;
  heading: string;
  body: string;
  mode: 'add' | 'replace';
  adopted: boolean;
}

interface DraftEvidence {
  key: string;
  evidence: Evidence;
  adopted: boolean;
}

interface DraftRelation {
  key: string;
  relation: PendingRelation;
  adopted: boolean;
}

interface DraftAlias {
  key: string;
  value: string;
  adopted: boolean;
}

const RELATION_KIND_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

interface PreviewData {
  changeSet?: ChangeSet;
  concepts: Concept[];
  relations: Awaited<ReturnType<Store['getRelations']>>;
  sources: Source[];
}

function ChangePreviewInner(props: ChangePreviewProps) {
  const { store, ready } = useWikiStore();
  const [localChangeSet, setLocalChangeSet] = useState<ChangeSet | undefined>(props.changeSet);
  const [summaryDraft, setSummaryDraft] = useState({ present: false, value: '', adopted: true });
  const [sectionsDraft, setSectionsDraft] = useState<DraftSection[]>([]);
  const [aliasesDraft, setAliasesDraft] = useState<DraftAlias[]>([]);
  const [evidenceDraft, setEvidenceDraft] = useState<DraftEvidence[]>([]);
  const [relationsDraft, setRelationsDraft] = useState<DraftRelation[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const query = useStoreQuery<PreviewData>(
    async () => {
      const [changeSets, concepts, relations, sources] = await Promise.all([
        store.getChangeSets(),
        store.getConcepts(),
        store.getRelations(),
        store.getSources(),
      ]);
      const changeSet =
        props.changeSet ?? changeSets.find((item) => item.id === props.changeSetId);
      return { changeSet, concepts, relations, sources };
    },
    [store, props.changeSetId, props.changeSet],
    { changeSet: props.changeSet, concepts: [], relations: [], sources: [] }
  );

  const changeSet = localChangeSet ?? query.data.changeSet;

  useEffect(() => {
    if (!changeSet) return;
    setSummaryDraft({
      present: changeSet.patch.summary !== undefined,
      value: changeSet.patch.summary ?? '',
      adopted: changeSet.patch.summary !== undefined,
    });
    setSectionsDraft([
      ...(changeSet.patch.replaceSections ?? []).map((section, index) => ({
        key: `replace-${index}-${section.heading}`,
        heading: section.heading,
        body: section.body,
        mode: 'replace' as const,
        adopted: true,
      })),
      ...(changeSet.patch.addSections ?? []).map((section, index) => ({
        key: `add-${index}-${section.heading}`,
        heading: section.heading,
        body: section.body,
        mode: 'add' as const,
        adopted: true,
      })),
    ]);
    setAliasesDraft(
      (changeSet.patch.addAliases ?? []).map((alias, index) => ({
        key: `alias-${index}-${alias}`,
        value: alias,
        adopted: true,
      }))
    );
    setEvidenceDraft(
      changeSet.newEvidence.map((evidence, index) => ({
        key: `ev-${index}-${evidence.id}`,
        evidence: { ...evidence },
        adopted: true,
      }))
    );
    setRelationsDraft(
      changeSet.newRelations.map((relation, index) => ({
        key: `rel-${index}-${relation.from}-${relation.to}-${relation.kind}`,
        relation: { ...relation, evidenceIds: [...relation.evidenceIds] },
        adopted: true,
      }))
    );
    setError(null);
    setMessage(null);
    // 仅在切换变更集时重置草稿
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changeSet?.id]);

  const conceptById = useMemo(() => {
    const map = new Map<Id, Concept>();
    for (const concept of query.data.concepts) map.set(concept.id, concept);
    return map;
  }, [query.data.concepts]);

  const segmentLabel = useMemo(() => {
    const map = new Map<Id, { source: Source; label: string }>();
    for (const source of query.data.sources) {
      for (const segment of source.segments) {
        map.set(segment.id, { source, label: segment.label });
      }
    }
    return map;
  }, [query.data.sources]);

  const conceptName = (id: Id): string => conceptById.get(id)?.name ?? id;

  const buildFinalChangeSet = (): ChangeSet => {
    if (!changeSet) throw new Error('变更集尚未加载');
    const patch: WikiPatch = {};
    if (summaryDraft.present && summaryDraft.adopted) {
      patch.summary = summaryDraft.value;
    }
    const replaceSections = sectionsDraft
      .filter((section) => section.adopted && section.mode === 'replace')
      .map((section) => {
        if (!section.heading.trim()) throw new Error('段落标题不能为空');
        return { heading: section.heading.trim(), body: section.body };
      });
    const addSections = sectionsDraft
      .filter((section) => section.adopted && section.mode === 'add')
      .map((section) => {
        if (!section.heading.trim()) throw new Error('段落标题不能为空');
        return { heading: section.heading.trim(), body: section.body };
      });
    if (replaceSections.length > 0) patch.replaceSections = replaceSections;
    if (addSections.length > 0) patch.addSections = addSections;
    const addAliases = aliasesDraft
      .filter((alias) => alias.adopted && alias.value.trim())
      .map((alias) => alias.value.trim());
    if (addAliases.length > 0) patch.addAliases = addAliases;

    const newEvidence = evidenceDraft
      .filter((item) => item.adopted)
      .map((item) => ({ ...item.evidence }));
    const newRelations = relationsDraft
      .filter((item) => item.adopted)
      .map((item) => ({
        ...item.relation,
        evidenceIds: [...item.relation.evidenceIds],
        manualReason: item.relation.manualReason?.trim() || undefined,
      }));

    return rebuildChangeSet(changeSet, patch, newEvidence, newRelations);
  };

  const onConfirm = async (): Promise<void> => {
    if (!changeSet) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const finalChangeSet = buildFinalChangeSet();
      const result = await confirmChangeSet(store, finalChangeSet);
      if (result.applied) {
        setLocalChangeSet(result.changeSet);
        const revision = result.concept?.wiki.revision;
        setMessage(
          `已写入 Wiki${revision !== undefined ? `（修订 v${revision}）` : ''}：证据 ${
            finalChangeSet.newEvidence.length
          } 条，关系 ${result.relations.length} 条。`
        );
      } else {
        if (result.changeSet.status === 'confirmed') {
          setLocalChangeSet(result.changeSet);
        }
        setMessage('同一变更已写入过，本次未重复应用（revision 未变）。');
      }
      props.onApplied?.(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '确认失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const onDiscard = async (): Promise<void> => {
    if (!changeSet) return;
    setSubmitting(true);
    setError(null);
    try {
      const discarded = await discardChangeSet(store, changeSet);
      setLocalChangeSet(discarded);
      setMessage('已放弃这次更新；原文仍保留在资料中，Wiki 未修改。');
      props.onDiscarded?.(discarded);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '放弃更新失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || (query.loading && !changeSet)) {
    return <p className="wiki-muted">正在加载变更预览…</p>;
  }

  if (!changeSet) {
    return (
      <div className="wiki-change-preview">
        <p className="wiki-error" role="alert">
          未找到变更集{props.changeSetId ? `：${props.changeSetId}` : ''}。
        </p>
        {props.onClose ? (
          <button type="button" className="wiki-btn" onClick={props.onClose}>
            关闭
          </button>
        ) : null}
      </div>
    );
  }

  const concept = conceptById.get(changeSet.conceptId);
  const status = changeSet.status;
  const statusLabel =
    status === 'confirmed' ? '已写入' : status === 'discarded' ? '已放弃' : '待确认 · 尚未写入';
  const currentRevision = concept?.wiki.revision;

  return (
    <div className="wiki-change-preview" data-testid="change-preview">
      <header className="wiki-change-preview__header">
        <div>
          <h3>
            {concept?.name ?? changeSet.conceptId}{' '}
            <span className="wiki-muted wiki-small">
              {currentRevision !== undefined
                ? `v${currentRevision} → v${currentRevision + 1}`
                : ''}
            </span>
          </h3>
          <p className="wiki-muted wiki-small">
            <span className={`wiki-status-badge wiki-status-badge--${status}`}>{statusLabel}</span>{' '}
            <span className="mono">{changeSet.idempotencyKey}</span>
          </p>
        </div>
        {props.onClose ? (
          <button type="button" className="wiki-icon-btn" aria-label="关闭预览" onClick={props.onClose}>
            ×
          </button>
        ) : null}
      </header>

      <section className="wiki-preview-section">
        <h4>已有解释</h4>
        <div className="wiki-existing-box">
          <p>
            <strong>摘要：</strong>
            {concept?.wiki.summary || '（暂无摘要）'}
          </p>
          {concept?.wiki.sections.map((section) => (
            <p key={section.heading} className="wiki-small">
              <strong>{section.heading}：</strong>
              {section.body}
            </p>
          ))}
        </div>
      </section>

      <section className="wiki-preview-section">
        <h4>Wiki 正文更新</h4>
        {!summaryDraft.present && sectionsDraft.length === 0 && aliasesDraft.length === 0 ? (
          <p className="wiki-muted wiki-small">本次没有 Wiki 正文修改。</p>
        ) : null}

        {summaryDraft.present ? (
          <div className="wiki-preview-item">
            <label className="wiki-preview-item__head">
              <input
                type="checkbox"
                checked={summaryDraft.adopted}
                onChange={(event) =>
                  setSummaryDraft((previous) => ({ ...previous, adopted: event.target.checked }))
                }
              />
              <span className="badge">摘要</span>
              <span>拟修改摘要</span>
            </label>
            <textarea
              className="wiki-textarea"
              rows={3}
              aria-label="拟修改摘要"
              value={summaryDraft.value}
              onChange={(event) =>
                setSummaryDraft((previous) => ({ ...previous, value: event.target.value }))
              }
            />
          </div>
        ) : null}

        {sectionsDraft.map((section, index) => (
          <div key={section.key} className="wiki-preview-item">
            <div className="wiki-preview-item__head">
              <label>
                <input
                  type="checkbox"
                  checked={section.adopted}
                  onChange={(event) =>
                    setSectionsDraft((previous) =>
                      previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, adopted: event.target.checked } : item
                      )
                    )
                  }
                />
                <span className="badge">{section.mode === 'add' ? '新增段落' : '替换段落'}</span>
                <span>采纳</span>
              </label>
              <button
                type="button"
                className="wiki-link-btn"
                onClick={() =>
                  setSectionsDraft((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
                }
              >
                关闭
              </button>
            </div>
            <input
              className="wiki-input"
              type="text"
              aria-label="段落标题"
              value={section.heading}
              onChange={(event) =>
                setSectionsDraft((previous) =>
                  previous.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, heading: event.target.value } : item
                  )
                )
              }
            />
            <textarea
              className="wiki-textarea"
              rows={5}
              aria-label="段落正文"
              value={section.body}
              onChange={(event) =>
                setSectionsDraft((previous) =>
                  previous.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, body: event.target.value } : item
                  )
                )
              }
            />
          </div>
        ))}

        {aliasesDraft.length > 0 ? (
          <div className="wiki-preview-item">
            <div className="wiki-preview-item__head">
              <span className="badge">别名</span>
            </div>
            {aliasesDraft.map((alias, index) => (
              <div key={alias.key} className="wiki-inline-form">
                <label>
                  <input
                    type="checkbox"
                    checked={alias.adopted}
                    onChange={(event) =>
                      setAliasesDraft((previous) =>
                        previous.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, adopted: event.target.checked } : item
                        )
                      )
                    }
                  />{' '}
                  采纳
                </label>
                <input
                  className="wiki-input"
                  type="text"
                  aria-label="别名"
                  value={alias.value}
                  onChange={(event) =>
                    setAliasesDraft((previous) =>
                      previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, value: event.target.value } : item
                      )
                    )
                  }
                />
                <button
                  type="button"
                  className="wiki-link-btn"
                  onClick={() =>
                    setAliasesDraft((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  关闭
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="wiki-preview-section">
        <h4>新证据（{evidenceDraft.length}）</h4>
        {evidenceDraft.length === 0 ? (
          <p className="wiki-muted wiki-small">本次没有新增证据。</p>
        ) : (
          evidenceDraft.map((item, index) => {
            const info = segmentLabel.get(item.evidence.segmentId);
            return (
              <div key={item.key} className="wiki-preview-item">
                <div className="wiki-preview-item__head">
                  <label>
                    <input
                      type="checkbox"
                      checked={item.adopted}
                      onChange={(event) =>
                        setEvidenceDraft((previous) =>
                          previous.map((draft, itemIndex) =>
                            itemIndex === index ? { ...draft, adopted: event.target.checked } : draft
                          )
                        )
                      }
                    />
                    <span className="badge">证据</span>
                    <span>{item.evidence.id}</span>
                  </label>
                  <button
                    type="button"
                    className="wiki-link-btn"
                    onClick={() =>
                      setEvidenceDraft((previous) =>
                        previous.filter((_, itemIndex) => itemIndex !== index)
                      )
                    }
                  >
                    关闭
                  </button>
                </div>
                <p className="wiki-muted wiki-small">
                  {info ? `${info.source.title} · ${info.label}` : `来源片段 ${item.evidence.segmentId}`}
                </p>
                <textarea
                  className="wiki-textarea"
                  rows={3}
                  aria-label="证据引文"
                  value={item.evidence.quote}
                  onChange={(event) =>
                    setEvidenceDraft((previous) =>
                      previous.map((draft, itemIndex) =>
                        itemIndex === index
                          ? { ...draft, evidence: { ...draft.evidence, quote: event.target.value } }
                          : draft
                      )
                    )
                  }
                />
              </div>
            );
          })
        )}
        <p className="wiki-muted wiki-small">引文需为原文片段的连续子串，否则确认时会提示并保留预览。</p>
      </section>

      <section className="wiki-preview-section">
        <h4>待确认关系（{relationsDraft.length}）</h4>
        {relationsDraft.length === 0 ? (
          <p className="wiki-muted wiki-small">本次没有新增关系；仅词语共现不会自动成为知识关系。</p>
        ) : (
          relationsDraft.map((item, index) => {
            const existing = findExistingRelation(query.data.relations, item.relation);
            return (
              <div key={item.key} className="wiki-preview-item">
                <div className="wiki-preview-item__head">
                  <label>
                    <input
                      type="checkbox"
                      checked={item.adopted}
                      onChange={(event) =>
                        setRelationsDraft((previous) =>
                          previous.map((draft, itemIndex) =>
                            itemIndex === index ? { ...draft, adopted: event.target.checked } : draft
                          )
                        )
                      }
                    />
                    <span className="badge">{RELATION_KIND_LABEL[item.relation.kind]}</span>
                    <span>
                      {conceptName(item.relation.from)} → {conceptName(item.relation.to)}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="wiki-link-btn"
                    onClick={() =>
                      setRelationsDraft((previous) =>
                        previous.filter((_, itemIndex) => itemIndex !== index)
                      )
                    }
                  >
                    关闭
                  </button>
                </div>
                {existing ? (
                  <p className="wiki-muted wiki-small">
                    已有同类关系（{existing.id}），确认后合并证据而不重复建边。
                  </p>
                ) : null}
                <div className="wiki-inline-form">
                  <select
                    className="wiki-select"
                    aria-label="关系类型"
                    value={item.relation.kind}
                    onChange={(event) =>
                      setRelationsDraft((previous) =>
                        previous.map((draft, itemIndex) =>
                          itemIndex === index
                            ? {
                                ...draft,
                                relation: {
                                  ...draft.relation,
                                  kind: event.target.value as RelationKind,
                                },
                              }
                            : draft
                        )
                      )
                    }
                  >
                    <option value="related">相关（无向）</option>
                    <option value="prereq">前置（from 是基础 → to）</option>
                    <option value="applies">应用（from 概念 → to 方法）</option>
                  </select>
                  <input
                    className="wiki-input"
                    type="text"
                    aria-label="关系理由"
                    placeholder="关系理由（可选）"
                    value={item.relation.manualReason ?? ''}
                    onChange={(event) =>
                      setRelationsDraft((previous) =>
                        previous.map((draft, itemIndex) =>
                          itemIndex === index
                            ? {
                                ...draft,
                                relation: { ...draft.relation, manualReason: event.target.value },
                              }
                            : draft
                        )
                      )
                    }
                  />
                </div>
                <p className="wiki-muted wiki-small">
                  证据：{item.relation.evidenceIds.join('、') || '无'}
                </p>
              </div>
            );
          })
        )}
      </section>

      {error ? (
        <p className="wiki-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="wiki-success" role="status">
          {message}
        </p>
      ) : null}

      <footer className="wiki-change-preview__footer">
        {status !== 'confirmed' && status !== 'discarded' ? (
          <button
            type="button"
            className="wiki-btn"
            onClick={() => void onDiscard()}
            disabled={submitting}
          >
            放弃更新
          </button>
        ) : null}
        {status === 'confirmed' ? (
          <button
            type="button"
            className="wiki-btn"
            onClick={() => void onConfirm()}
            disabled={submitting}
          >
            {submitting ? '确认中…' : '再次确认（验证幂等）'}
          </button>
        ) : (
          <button
            type="button"
            className="wiki-btn wiki-btn--primary"
            onClick={() => void onConfirm()}
            disabled={submitting || status === 'discarded'}
          >
            {submitting ? '确认中…' : '确认更新'}
          </button>
        )}
        {props.onClose ? (
          <button type="button" className="wiki-btn" onClick={props.onClose}>
            收起预览
          </button>
        ) : null}
      </footer>
    </div>
  );
}

export function ChangePreview(props: ChangePreviewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <ChangePreviewInner {...props} />
    </WikiStoreBoundary>
  );
}
