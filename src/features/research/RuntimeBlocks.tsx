// 正文当前段落下方渲染运行中块：本地示例徽标、取消、保留到本页（由 BlockRenderer 回调）

import type { BlockRendererProps, InteractionState, RuntimeBlock } from '../../contracts';
import { runtimeBlockToBlock } from './actions';
import { DynamicBlockRenderer } from './dynamicBridge';

export interface RuntimeBlocksProps {
  blocks: RuntimeBlock[];
  origin: 'local' | 'model';
  active: boolean;
  cancelled: boolean;
  error: string | null;
  interactions: InteractionState;
  onKeep: BlockRendererProps['onKeep'];
  onEditText: BlockRendererProps['onEditText'];
  onInteractionChange: BlockRendererProps['onInteractionChange'];
  onOpenConcept: BlockRendererProps['onOpenConcept'];
  onOpenEvidence: BlockRendererProps['onOpenEvidence'];
  onCancel: () => void;
}

export function RuntimeBlocks({
  blocks,
  origin,
  active,
  cancelled,
  error,
  interactions,
  onKeep,
  onEditText,
  onInteractionChange,
  onOpenConcept,
  onOpenEvidence,
  onCancel,
}: RuntimeBlocksProps) {
  if (blocks.length === 0 && !active && !error && !cancelled) return null;

  const badge = origin === 'local' ? '本地示例' : '实时模型';
  const statusText = active ? '生成中…' : cancelled ? '已取消' : error ? '生成出错' : '已完成';

  return (
    <section
      className="runtime-blocks"
      data-testid="runtime-blocks"
      aria-label="运行中块"
      data-runtime-origin={origin}
    >
      <header className="runtime-blocks__header">
        <span className="badge" data-testid="runtime-origin-badge">
          {badge}
        </span>
        <span className="runtime-blocks__status" role="status">
          {statusText}
        </span>
        {active ? (
          <button type="button" className="btn btn--small" onClick={onCancel}>
            取消
          </button>
        ) : null}
      </header>

      {active && blocks.length === 0 ? (
        <p className="muted" role="status">
          正在生成本地示例…
        </p>
      ) : null}

      {blocks.map((runtimeBlock) => {
        const block = runtimeBlockToBlock(runtimeBlock);
        return (
          <div
            key={runtimeBlock.blockId}
            className="runtime-block"
            data-runtime-block-id={runtimeBlock.blockId}
            data-block-kind={runtimeBlock.kind}
          >
            <DynamicBlockRenderer
              blocks={[block]}
              interactions={interactions}
              onInteractionChange={onInteractionChange}
              onKeep={onKeep}
              onEditText={onEditText}
              onOpenConcept={onOpenConcept}
              onOpenEvidence={onOpenEvidence}
            />
          </div>
        );
      })}

      {error ? (
        <p className="error-text" role="alert">
          生成出错：{error}
        </p>
      ) : null}
      {cancelled ? (
        <p className="muted" role="status">
          已取消本次生成，迟到的旧事件不会再改动草稿或已保存块。
        </p>
      ) : null}
    </section>
  );
}
