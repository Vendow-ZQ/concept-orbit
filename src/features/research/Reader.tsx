// 正文阅读区：按 page.blocks 顺序渲染；段落/摘录由研究页负责，其余已保存块交给 features/dynamic

import type { MouseEvent } from 'react';
import type {
  BlockRendererProps,
  Concept,
  Evidence,
  Id,
  InteractionState,
  ParagraphBlock,
  ResearchPage,
  RuntimeBlock,
  Source,
} from '../../contracts';
import { DynamicBlockRenderer } from './dynamicBridge';
import { RuntimeBlocks } from './RuntimeBlocks';
import { renderTextWithTerms } from './terms';
import type { SelectionRect } from './SelectionToolbar';

export interface TextSelectionPayload {
  text: string;
  blockId: Id;
  rect: SelectionRect;
}

export interface ReaderProps {
  page: ResearchPage;
  concepts: Concept[];
  sources: Source[];
  evidenceById: Map<Id, Evidence>;
  interactions: InteractionState;
  runtimeBlocks: RuntimeBlock[];
  runtimeOrigin: 'local' | 'model' | null;
  runtimeActive: boolean;
  runtimeCancelled: boolean;
  runtimeError: string | null;
  runtimeAnchorBlockId: Id | null;
  activeBlockId: Id | null;
  onActiveBlockChange: (blockId: Id) => void;
  onSelection: (payload: TextSelectionPayload) => void;
  onOpenConcept: (conceptId: Id) => void;
  onOpenEvidence: (evidenceId: Id) => void;
  onInteractionChange: BlockRendererProps['onInteractionChange'];
  onKeep: BlockRendererProps['onKeep'];
  onEditText: BlockRendererProps['onEditText'];
  onCancelRun: () => void;
}

function citationLabel(evidenceId: Id, evidenceById: Map<Id, Evidence>, sourceById: Map<Id, Source>): string {
  const evidence = evidenceById.get(evidenceId);
  if (!evidence) return '引文（来源缺失）';
  const source = sourceById.get(evidence.sourceId);
  if (!source) return '引文（来源缺失）';
  return `引文 · ${source.course}`;
}

function CitationChips({
  evidenceIds,
  evidenceById,
  sourceById,
  onOpenEvidence,
}: {
  evidenceIds: Id[];
  evidenceById: Map<Id, Evidence>;
  sourceById: Map<Id, Source>;
  onOpenEvidence: (evidenceId: Id) => void;
}) {
  if (evidenceIds.length === 0) {
    return <p className="research-block__empty muted">本段暂无引文</p>;
  }
  return (
    <div className="citation-list">
      {evidenceIds.map((evidenceId) => {
        const evidence = evidenceById.get(evidenceId);
        const missing = !evidence || !sourceById.has(evidence.sourceId);
        return (
          <button
            key={evidenceId}
            type="button"
            className={`citation${missing ? ' citation--missing' : ''}`}
            data-evidence-id={evidenceId}
            title={evidence ? evidence.quote : `来源缺失：${evidenceId}`}
            onClick={() => onOpenEvidence(evidenceId)}
          >
            {citationLabel(evidenceId, evidenceById, sourceById)}
          </button>
        );
      })}
    </div>
  );
}

function extractSelection(): TextSelectionPayload | null {
  if (typeof window === 'undefined') return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const text = selection.toString().trim();
  if (!text) return null;
  const range = selection.getRangeAt(0);
  const container = range.commonAncestorContainer;
  const element =
    container.nodeType === 1
      ? (container as Element)
      : container.parentElement;
  const paragraphEl = element?.closest<HTMLElement>('[data-paragraph-id]');
  const blockId = paragraphEl?.dataset.paragraphId;
  if (!blockId) return null;
  const rect =
    typeof range.getBoundingClientRect === 'function'
      ? range.getBoundingClientRect()
      : { left: 0, top: 0, width: 0, height: 0 };
  return {
    text,
    blockId,
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
}

export function Reader({
  page,
  concepts,
  sources,
  evidenceById,
  interactions,
  runtimeBlocks,
  runtimeOrigin,
  runtimeActive,
  runtimeCancelled,
  runtimeError,
  runtimeAnchorBlockId,
  activeBlockId,
  onActiveBlockChange,
  onSelection,
  onOpenConcept,
  onOpenEvidence,
  onInteractionChange,
  onKeep,
  onEditText,
  onCancelRun,
}: ReaderProps) {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const anchorExists =
    runtimeAnchorBlockId !== null && page.blocks.some((block) => block.id === runtimeAnchorBlockId);
  const renderRuntimeAtEnd = runtimeOrigin !== null && !anchorExists;

  const handleSelectionEnd = () => {
    const payload = extractSelection();
    if (!payload) return;
    onSelection(payload);
    onActiveBlockChange(payload.blockId);
  };

  const handleContainerClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.selection-toolbar')) return;
    const blockEl = target?.closest<HTMLElement>('[data-block-id]');
    if (blockEl?.dataset.blockId) onActiveBlockChange(blockEl.dataset.blockId);
  };

  const renderRuntime = () => {
    if (!runtimeOrigin) return null;
    return (
      <RuntimeBlocks
        blocks={runtimeBlocks}
        origin={runtimeOrigin}
        active={runtimeActive}
        cancelled={runtimeCancelled}
        error={runtimeError}
        interactions={interactions}
        onKeep={onKeep}
        onEditText={onEditText}
        onInteractionChange={onInteractionChange}
        onOpenConcept={onOpenConcept}
        onOpenEvidence={onOpenEvidence}
        onCancel={onCancelRun}
      />
    );
  };

  return (
    <div
      className="research-reader"
      onMouseUp={handleSelectionEnd}
      onKeyUp={handleSelectionEnd}
      onClick={handleContainerClick}
    >
      {page.blocks.map((block) => {
        const active = activeBlockId === block.id;
        const blockClass = `research-block research-block--${block.kind}${active ? ' research-block--active' : ''}`;
        if (block.kind === 'paragraph') {
          const paragraph = block as ParagraphBlock;
          return (
            <div key={block.id}>
              <section
                className={blockClass}
                data-block-id={block.id}
                data-paragraph-id={block.id}
                data-block-kind={block.kind}
                tabIndex={-1}
                onFocus={() => onActiveBlockChange(block.id)}
              >
                {paragraph.caption ? (
                  <div className="research-block__meta">
                    <span className="badge">正文</span>
                    <span className="muted">{paragraph.caption}</span>
                  </div>
                ) : null}
                <p className="research-paragraph">
                  {renderTextWithTerms(paragraph.text, concepts, onOpenConcept)}
                </p>
                <CitationChips
                  evidenceIds={paragraph.evidenceIds}
                  evidenceById={evidenceById}
                  sourceById={sourceById}
                  onOpenEvidence={onOpenEvidence}
                />
              </section>
              {runtimeAnchorBlockId === block.id ? renderRuntime() : null}
            </div>
          );
        }

        return (
          <div key={block.id}>
            <section
              className={blockClass}
              data-block-id={block.id}
              data-block-kind={block.kind}
              tabIndex={-1}
              onFocus={() => onActiveBlockChange(block.id)}
            >
              <div className="research-block__meta">
                <span className="badge">{block.kind === 'conceptEmbed' ? '概念' : '已保存块'}</span>
                {block.caption ? <span className="muted">{block.caption}</span> : null}
              </div>
              <DynamicBlockRenderer
                blocks={[block]}
                interactions={interactions}
                onInteractionChange={onInteractionChange}
                onKeep={onKeep}
                onEditText={onEditText}
                onOpenConcept={onOpenConcept}
                onOpenEvidence={onOpenEvidence}
              />
            </section>
            {runtimeAnchorBlockId === block.id ? renderRuntime() : null}
          </div>
        );
      })}

      {renderRuntimeAtEnd ? renderRuntime() : null}
    </div>
  );
}
