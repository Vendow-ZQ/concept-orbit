// 「更新概念」入口：导入/问答后展示；点击生成 pending ChangeSet 并打开页内预览，
// 预览态与已写入态分明，只有用户确认后才原子写入 Wiki / 证据 / 关系。

import { useState } from 'react';
import type { Evidence, Id, PendingRelation, Store } from '../../contracts';
import { ChangePreview } from './ChangePreview';
import { createChangeSet, type ConfirmResult } from './changeset';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';

export interface WikiUpdateBlockProps {
  store?: Store;
  ready?: boolean;
  conceptId: Id;
  text: string;
  sectionHeading?: string;
  blockId?: Id;
  newEvidence?: Evidence[];
  evidenceIds?: Id[];
  relations?: PendingRelation[];
  title?: string;
  onOpenChangePreview?: (changeSetId: Id) => void;
  onApplied?: (result: ConfirmResult) => void;
}

type UpdateState = 'idle' | 'creating' | 'preview' | 'applied';

function WikiUpdateBlockInner(props: WikiUpdateBlockProps) {
  const { store, ready } = useWikiStore();
  const [state, setState] = useState<UpdateState>('idle');
  const [changeSetId, setChangeSetId] = useState<Id | null>(null);
  const [error, setError] = useState<string | null>(null);

  const createPreview = async (): Promise<void> => {
    const body = props.text.trim();
    if (!body) {
      setError('没有可更新的内容');
      return;
    }
    setState('creating');
    setError(null);
    try {
      const concept = await store.getConcept(props.conceptId);
      if (!concept) throw new Error(`概念不存在：${props.conceptId}`);
      const fallbackEvidenceIds =
        props.evidenceIds ?? (props.newEvidence ?? []).map((evidence) => evidence.id);
      const relations = (props.relations ?? []).map((relation) => ({
        ...relation,
        evidenceIds:
          relation.evidenceIds.length > 0 ? relation.evidenceIds : fallbackEvidenceIds,
      }));
      const changeSet = createChangeSet({
        conceptId: props.conceptId,
        blockId: props.blockId,
        baseRevision: concept.wiki.revision,
        patch: {
          addSections: [
            {
              heading: props.sectionHeading?.trim() || '补充说明',
              body,
            },
          ],
        },
        newEvidence: props.newEvidence ?? [],
        newRelations: relations,
      });
      await store.putChangeSet(changeSet);
      setChangeSetId(changeSet.id);
      setState('preview');
      props.onOpenChangePreview?.(changeSet.id);
    } catch (err: unknown) {
      setState('idle');
      setError(err instanceof Error ? err.message : '生成更新预览失败，请重试');
    }
  };

  return (
    <section className="wiki-update-block" aria-label={props.title ?? '更新概念'}>
      <div className="wiki-update-block__head">
        <div>
          <strong>{props.title ?? '更新概念'}</strong>
          <p className="wiki-muted wiki-small">
            {state === 'applied'
              ? '已写入 Wiki。'
              : state === 'preview'
                ? '预览态：尚未写入，确认后才更新 Wiki、证据与关系。'
                : '把这段理解整理成变更预览，由你确认后写入共享概念。'}
          </p>
        </div>
        <span
          className={`wiki-status-badge wiki-status-badge--${
            state === 'applied' ? 'confirmed' : state === 'preview' ? 'pending' : 'idle'
          }`}
        >
          {state === 'applied' ? '已写入' : state === 'preview' ? '待确认' : '未生成'}
        </span>
      </div>

      {state === 'idle' || state === 'creating' ? (
        <button
          type="button"
          className="wiki-btn wiki-btn--primary"
          onClick={() => void createPreview()}
          disabled={state === 'creating' || !ready}
        >
          {state === 'creating' ? '生成预览中…' : '更新概念'}
        </button>
      ) : null}

      {error ? (
        <p className="wiki-error" role="alert">
          {error}
        </p>
      ) : null}

      {changeSetId ? (
        <ChangePreview
          store={store}
          changeSetId={changeSetId}
          onClose={() => {
            setChangeSetId(null);
            setState('idle');
          }}
          onApplied={(result) => {
            if (result.applied) setState('applied');
            props.onApplied?.(result);
          }}
        />
      ) : null}
    </section>
  );
}

export function WikiUpdateBlock(props: WikiUpdateBlockProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <WikiUpdateBlockInner {...props} />
    </WikiStoreBoundary>
  );
}
