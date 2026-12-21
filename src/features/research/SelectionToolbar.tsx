// 选区工具条：选中正文文字后出现「解释」「用其他来源对照」「试一下温度」

import type { CSSProperties } from 'react';
import type { GenerationAction } from '../../contracts';

export interface SelectionRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SelectionToolbarProps {
  text: string;
  rect?: SelectionRect;
  onAction: (action: GenerationAction) => void;
  onDismiss?: () => void;
}

export function SelectionToolbar({ text, rect, onAction, onDismiss }: SelectionToolbarProps) {
  const style: CSSProperties = rect
    ? {
        position: 'fixed',
        left: Math.max(8, rect.left),
        top: Math.max(8, rect.top - 52),
        zIndex: 30,
      }
    : { position: 'fixed', left: 8, top: 8, zIndex: 30 };

  const preview = text.length > 24 ? `${text.slice(0, 24)}…` : text;

  return (
    <div
      className="selection-toolbar"
      role="toolbar"
      aria-label="选区操作"
      style={style}
      onMouseDown={(event) => event.preventDefault()}
    >
      <span className="selection-toolbar__quote" title={text}>
        “{preview}”
      </span>
      <button type="button" className="btn btn--small" onClick={() => onAction('explain')}>
        解释
      </button>
      <button type="button" className="btn btn--small" onClick={() => onAction('compare')}>
        用其他来源对照
      </button>
      <button type="button" className="btn btn--small" onClick={() => onAction('experiment')}>
        试一下温度
      </button>
      {onDismiss ? (
        <button
          type="button"
          className="icon-btn"
          aria-label="关闭选区工具条"
          onClick={onDismiss}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
