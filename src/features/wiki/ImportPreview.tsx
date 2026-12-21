// 导入预览：展示识别到的已有概念与提及，可创建新概念、选择更新目标与待确认关系。
// 每条关系必须用户勾选并在 ChangePreview 确认后才写入；取消保留已导入原文，Wiki 不变。

import { useEffect, useMemo, useState } from 'react';
import type {
  ChangeSet,
  Concept,
  Id,
  Relation,
  RelationKind,
  Source,
  Store,
} from '../../contracts';
import { matchConcepts, normalizeTerm, suggestNewConcepts } from './aliasMatch';
import { ChangePreview } from './ChangePreview';
import { createChangeSet, findExistingRelation } from './changeset';
import { buildImportProposal, slugify, type ImportRelationChoice } from './importSource';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface ImportPreviewProps {
  store?: Store;
  ready?: boolean;
  source: Source;
  onClose: () => void;
  onOpenChangePreview?: (changeSet: ChangeSet) => void;
  onConceptCreated?: (concept: Concept) => void;
}

interface RelationDraft {
  checked: boolean;
  kind: RelationKind;
  reason: string;
}

const RELATION_KIND_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

function makeConceptId(name: string, existing: Concept[]): string {
  const base = `concept-${slugify(name).slice(0, 32)}`;
  const ids = new Set(existing.map((concept) => concept.id));
  if (!ids.has(base)) return base;
  let suffix = 2;
  while (ids.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function relationDescription(target: Concept, other: Concept, kind: RelationKind): string {
  if (kind === 'related') return `${target.name} ↔ ${other.name}（相关）`;
  if (kind === 'prereq') return `${other.name} → ${target.name}（前置：${other.name} 是基础）`;
  return `${target.name} → ${other.name}（应用：${target.name} 用于 ${other.name}）`;
}

function MentionContext({
  text,
  start,
  end,
  matchedText,
}: {
  text: string;
  start: number;
  end: number;
  matchedText: string;
}) {
  const from = Math.max(0, start - 14);
  const to = Math.min(text.length, end + 22);
  return (
    <span className="wiki-mention-context">
      {from > 0 ? '…' : ''}
      {text.slice(from, start)}
      <mark>{matchedText}</mark>
      {text.slice(end, to)}
      {to < text.length ? '…' : ''}
    </span>
  );
}

function ImportPreviewInner(props: ImportPreviewProps) {
  const { store, ready } = useWikiStore();
  const source = props.source;
  const text = source.segments[0]?.text ?? '';

  const conceptsQuery = useStoreQuery<Concept[]>(
    () => store.getConcepts(),
    [store],
    []
  );
  const relationsQuery = useStoreQuery<Relation[]>(
    () => store.getRelations(),
    [store],
    []
  );

  const [extraConcepts, setExtraConcepts] = useState<Concept[]>([]);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<Id | null>(null);
  const [relationDrafts, setRelationDrafts] = useState<Record<Id, RelationDraft>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inlineChangeSetId, setInlineChangeSetId] = useState<Id | null>(null);

  const allConcepts = useMemo(() => {
    const map = new Map<Id, Concept>();
    for (const concept of conceptsQuery.data) map.set(concept.id, concept);
    for (const concept of extraConcepts) map.set(concept.id, concept);
    return Array.from(map.values());
  }, [conceptsQuery.data, extraConcepts]);

  // 本次会话中新建的概念仍归入「新建概念」区，不算作导入前已有的概念匹配
  const existingConcepts = useMemo(() => {
    const extraIds = new Set(extraConcepts.map((concept) => concept.id));
    return conceptsQuery.data.filter((concept) => !extraIds.has(concept.id));
  }, [conceptsQuery.data, extraConcepts]);

  const analysis = useMemo(
    () => matchConcepts({ title: source.title, text }, existingConcepts),
    [source.title, text, existingConcepts]
  );

  const suggestions = useMemo(
    () => suggestNewConcepts({ title: source.title, text }, allConcepts),
    [source.title, text, allConcepts]
  );

  const matchedConcepts = useMemo(() => {
    const byId = new Map(allConcepts.map((concept) => [concept.id, concept]));
    return analysis.matches
      .map((match) => byId.get(match.conceptId))
      .filter((concept): concept is Concept => Boolean(concept));
  }, [analysis.matches, allConcepts]);

  const createdConcepts = useMemo(() => extraConcepts, [extraConcepts]);

  const targetOptions = useMemo(() => {
    const seen = new Set<Id>();
    const result: Concept[] = [];
    for (const concept of [...matchedConcepts, ...createdConcepts]) {
      if (seen.has(concept.id)) continue;
      seen.add(concept.id);
      result.push(concept);
    }
    return result;
  }, [matchedConcepts, createdConcepts]);

  const targetKey = targetOptions.map((concept) => concept.id).join('|');

  useEffect(() => {
    if (targetOptions.length === 0) {
      setSelectedTargetId(null);
      return;
    }
    if (!selectedTargetId || !targetOptions.some((concept) => concept.id === selectedTargetId)) {
      setSelectedTargetId(targetOptions[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, selectedTargetId]);

  const targetConcept = allConcepts.find((concept) => concept.id === selectedTargetId);

  const otherOptions = useMemo(() => {
    if (!targetConcept) return [];
    const matchedIds = new Set(matchedConcepts.map((concept) => concept.id));
    return targetOptions.filter(
      (concept) =>
        concept.id !== targetConcept.id &&
        (matchedIds.has(concept.id) || extraConcepts.some((item) => item.id === concept.id))
    );
  }, [targetConcept, targetOptions, matchedConcepts, extraConcepts]);

  const createConcept = async (rawName: string): Promise<void> => {
    const name = rawName.trim();
    if (!name) {
      setCreateError('请输入新概念名称');
      return;
    }
    const normalized = normalizeTerm(name);
    const duplicate = allConcepts.find(
      (concept) =>
        normalizeTerm(concept.name) === normalized ||
        concept.aliases.some((alias) => normalizeTerm(alias) === normalized)
    );
    if (duplicate) {
      setSelectedTargetId(duplicate.id);
      setNewName('');
      setCreateError(`已存在概念「${duplicate.name}」，已选中它`);
      return;
    }
    const now = new Date().toISOString();
    const concept: Concept = {
      id: makeConceptId(name, allConcepts),
      name,
      aliases: [],
      wiki: { summary: '', sections: [], revision: 0, updatedAt: now, updatedBy: 'user' },
    };
    try {
      await store.putConcept(concept);
      setExtraConcepts((previous) => [...previous, concept]);
      setNewName('');
      setCreateError(null);
      props.onConceptCreated?.(concept);
      if (!selectedTargetId) setSelectedTargetId(concept.id);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : '创建概念失败，请重试');
    }
  };

  const getDraft = (otherId: Id): RelationDraft =>
    relationDrafts[otherId] ?? { checked: false, kind: 'related', reason: '' };

  const updateDraft = (otherId: Id, patch: Partial<RelationDraft>): void => {
    setRelationDrafts((previous) => ({
      ...previous,
      [otherId]: { ...(previous[otherId] ?? { checked: false, kind: 'related', reason: '' }), ...patch },
    }));
  };

  const onSubmit = async (): Promise<void> => {
    if (!targetConcept) {
      setError('请先选择一个已有概念，或新建概念后再生成预览');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const choices: ImportRelationChoice[] = [];
      for (const other of otherOptions) {
        const draft = getDraft(other.id);
        if (!draft.checked) continue;
        choices.push({
          otherConcept: other,
          kind: draft.kind,
          manualReason: draft.reason,
        });
      }
      const proposal = buildImportProposal({
        source,
        targetConcept,
        relationChoices: choices,
      });
      const changeSet = createChangeSet({
        conceptId: targetConcept.id,
        requestId: `import-${source.id}`,
        baseRevision: targetConcept.wiki.revision,
        patch: proposal.patch,
        newEvidence: proposal.newEvidence,
        newRelations: proposal.newRelations,
      });
      await store.putChangeSet(changeSet);
      if (props.onOpenChangePreview) {
        props.onOpenChangePreview(changeSet);
      } else {
        setInlineChangeSetId(changeSet.id);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '生成预览失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  if (inlineChangeSetId) {
    return (
      <div className="wiki-modal-layer">
        <div className="wiki-modal-backdrop" aria-hidden="true" />
        <section
          className="wiki-modal wiki-modal--wide"
          role="dialog"
          aria-modal="true"
          aria-label="更新预览"
        >
          <header className="wiki-modal__header">
            <h2>更新预览</h2>
            <button
              type="button"
              className="wiki-icon-btn"
              aria-label="关闭更新预览"
              onClick={() => setInlineChangeSetId(null)}
            >
              ×
            </button>
          </header>
          <div className="wiki-modal__body">
            <ChangePreview
              changeSetId={inlineChangeSetId}
              store={store}
              onClose={() => setInlineChangeSetId(null)}
            />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="wiki-modal-layer">
      <div
        className="wiki-modal-backdrop"
        onClick={() => {
          if (!submitting) props.onClose();
        }}
        aria-hidden="true"
      />
      <section
        className="wiki-modal wiki-import-preview"
        role="dialog"
        aria-modal="true"
        aria-label="导入预览"
      >
        <header className="wiki-modal__header">
          <div>
            <h2>导入预览</h2>
            <p className="wiki-muted">
              原文已保存：{source.title}
              {source.segments[0] ? ` · ${source.segments[0].label}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="wiki-icon-btn"
            aria-label="关闭导入预览"
            onClick={props.onClose}
            disabled={submitting}
          >
            ×
          </button>
        </header>

        <div className="wiki-modal__body">
          {!ready || (conceptsQuery.loading && allConcepts.length === 0) ? (
            <p className="wiki-muted">正在读取概念与提及…</p>
          ) : (
            <>
              <section className="wiki-section">
                <h3>识别到的已有概念（{analysis.matches.length}）</h3>
                {analysis.matches.length === 0 ? (
                  <p className="wiki-muted">
                    没有命中已有概念名称或别名，可在下方新建概念后关联。
                  </p>
                ) : (
                  <ul className="wiki-match-list">
                    {analysis.matches.map((match) => {
                      const concept = allConcepts.find((item) => item.id === match.conceptId);
                      const selected = selectedTargetId === match.conceptId;
                      return (
                        <li
                          key={match.conceptId}
                          className={`wiki-match-card${selected ? ' wiki-match-card--selected' : ''}`}
                        >
                          <label className="wiki-match-card__head">
                            <input
                              type="radio"
                              name="import-target"
                              checked={selected}
                              onChange={() => setSelectedTargetId(match.conceptId)}
                            />
                            <span className="wiki-match-card__name">{match.conceptName}</span>
                            <span className="badge">
                              {match.matchType === 'exact' ? '精确名称' : `别名：${match.matchedTerm}`}
                            </span>
                            {match.inTitle ? <span className="badge">标题命中</span> : null}
                            <span className="wiki-muted">
                              {match.mentions.length > 0
                                ? `${match.mentions.length} 处提及`
                                : '仅标题命中'}
                            </span>
                          </label>
                          {match.mentions.length > 0 ? (
                            <ul className="wiki-mention-list">
                              {match.mentions.slice(0, 4).map((mention) => (
                                <li key={`${mention.start}-${mention.end}`}>
                                  <MentionContext
                                    text={text}
                                    start={mention.start}
                                    end={mention.end}
                                    matchedText={mention.matchedText}
                                  />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {concept ? (
                            <p className="wiki-muted wiki-small">
                              当前 Wiki 修订 v{concept.wiki.revision} ·{' '}
                              {concept.wiki.summary || '（暂无摘要）'}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {analysis.unmatched.length > 0 ? (
                <section className="wiki-section">
                  <h3>未匹配的标题片段</h3>
                  <div className="wiki-chip-row">
                    {analysis.unmatched.map((chunk) => (
                      <span key={chunk} className="wiki-chip">
                        {chunk}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="wiki-section">
                <h3>新建概念</h3>
                {suggestions.length > 0 ? (
                  <div className="wiki-chip-row">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="wiki-btn wiki-btn--small"
                        onClick={() => void createConcept(suggestion)}
                      >
                        创建概念「{suggestion}」
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="wiki-inline-form">
                  <input
                    className="wiki-input"
                    type="text"
                    value={newName}
                    placeholder="新概念名称，如 Top-p 采样"
                    aria-label="新概念名称"
                    onChange={(event) => setNewName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void createConcept(newName);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="wiki-btn"
                    onClick={() => void createConcept(newName)}
                  >
                    创建概念
                  </button>
                </div>
                {createError ? <p className="wiki-error">{createError}</p> : null}
                {createdConcepts.length > 0 ? (
                  <ul className="wiki-created-list">
                    {createdConcepts.map((concept) => (
                      <li key={concept.id}>
                        <label>
                          <input
                            type="radio"
                            name="import-target"
                            checked={selectedTargetId === concept.id}
                            onChange={() => setSelectedTargetId(concept.id)}
                          />
                          更新到新概念「{concept.name}」
                        </label>
                        <span className="badge">新概念</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>

              <section className="wiki-section">
                <h3>关联到概念（可选）</h3>
                {targetConcept ? (
                  <p className="wiki-muted wiki-small">
                    更新目标：<strong>{targetConcept.name}</strong>。以下关系默认不写入，勾选并确认后才会成为知识关系。
                  </p>
                ) : null}
                {!targetConcept ? (
                  <p className="wiki-muted">请先选择或新建一个概念作为更新目标。</p>
                ) : otherOptions.length === 0 ? (
                  <p className="wiki-muted">
                    暂无可关联的其他概念；可在上方新建概念（如 Top-p 采样）后回来勾选关系。
                  </p>
                ) : (
                  <ul className="wiki-relation-options">
                    {otherOptions.map((other) => {
                      const draft = getDraft(other.id);
                      const existing = findExistingRelation(relationsQuery.data, {
                        from: targetConcept.id,
                        to: other.id,
                        kind: draft.kind,
                      });
                      const anyExisting = relationsQuery.data.some(
                        (relation) =>
                          (relation.from === targetConcept.id && relation.to === other.id) ||
                          (relation.from === other.id && relation.to === targetConcept.id)
                      );
                      return (
                        <li key={other.id} className="wiki-relation-option">
                          <label className="wiki-relation-option__head">
                            <input
                              type="checkbox"
                              checked={draft.checked}
                              onChange={(event) =>
                                updateDraft(other.id, { checked: event.target.checked })
                              }
                            />
                            <span>{relationDescription(targetConcept, other, draft.kind)}</span>
                            {existing ? (
                              <span className="badge">已有同类关系，确认后合并证据</span>
                            ) : anyExisting ? (
                              <span className="badge">已有其他关系</span>
                            ) : null}
                          </label>
                          <div className="wiki-inline-form">
                            <label className="wiki-small">
                              关系类型{' '}
                              <select
                                className="wiki-select"
                                value={draft.kind}
                                aria-label={`${other.name} 的关系类型`}
                                onChange={(event) =>
                                  updateDraft(other.id, {
                                    kind: event.target.value as RelationKind,
                                  })
                                }
                              >
                                <option value="related">相关（无向）</option>
                                <option value="prereq">前置（对方是基础）</option>
                                <option value="applies">应用（当前概念用于对方）</option>
                              </select>
                            </label>
                            <input
                              className="wiki-input"
                              type="text"
                              value={draft.reason}
                              placeholder="关系理由（可选）"
                              aria-label={`${other.name} 的关系理由`}
                              onChange={(event) =>
                                updateDraft(other.id, { reason: event.target.value })
                              }
                            />
                          </div>
                          <p className="wiki-muted wiki-small">
                            类型：{RELATION_KIND_LABEL[draft.kind]} · 未勾选则不会写入关系
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {error ? (
                <p className="wiki-error" role="alert">
                  {error}
                </p>
              ) : null}
            </>
          )}
        </div>

        <footer className="wiki-modal__footer">
          <p className="wiki-muted wiki-small wiki-footer-note">
            取消只关闭预览，已保存的原文仍保留在资料中，Wiki 不会被修改。
          </p>
          <button type="button" className="wiki-btn" onClick={props.onClose} disabled={submitting}>
            取消（保留原文）
          </button>
          <button
            type="button"
            className="wiki-btn wiki-btn--primary"
            onClick={() => void onSubmit()}
            disabled={submitting || !targetConcept}
          >
            {submitting ? '生成中…' : '生成变更预览'}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function ImportPreview(props: ImportPreviewProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <ImportPreviewInner {...props} />
    </WikiStoreBoundary>
  );
}
