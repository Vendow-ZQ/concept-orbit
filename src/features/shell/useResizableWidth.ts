// 可拖拽边栏宽度：指针拖拽 + 键盘方向键微调，宽度写入 localStorage 以便跨刷新保留。
import { useCallback, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';

export interface ResizableWidthOptions {
  storageKey: string;
  defaultWidth: number;
  min: number;
  max: number;
  /** 拖拽手柄位于边栏哪一侧：右侧边栏拖左边缘，左侧边栏拖右边缘 */
  edge: 'left' | 'right';
}

export interface ResizerProps {
  role: 'separator';
  'aria-orientation': 'vertical';
  'aria-valuenow': number;
  'aria-valuemin': number;
  'aria-valuemax': number;
  tabIndex: 0;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readStoredWidth(storageKey: string, defaultWidth: number, min: number, max: number): number {
  if (typeof window === 'undefined') return defaultWidth;
  try {
    const stored = Number(window.localStorage.getItem(storageKey));
    return Number.isFinite(stored) && stored > 0 ? clamp(Math.round(stored), min, max) : defaultWidth;
  } catch {
    return defaultWidth;
  }
}

export function useResizableWidth({
  storageKey,
  defaultWidth,
  min,
  max,
  edge,
}: ResizableWidthOptions): { width: number; resizerProps: ResizerProps } {
  const [width, setWidth] = useState(() => readStoredWidth(storageKey, defaultWidth, min, max));
  const widthRef = useRef(width);
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  const apply = useCallback(
    (value: number): number => {
      const next = clamp(Math.round(value), min, max);
      widthRef.current = next;
      setWidth(next);
      return next;
    },
    [min, max]
  );

  const persist = useCallback(
    (value: number): void => {
      try {
        window.localStorage.setItem(storageKey, String(value));
      } catch {
        // 隐私模式等场景下无法写入时忽略，仅本次会话生效
      }
    },
    [storageKey]
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: widthRef.current,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.startX;
    apply(edge === 'right' ? drag.startWidth + delta : drag.startWidth - delta);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    persist(widthRef.current);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.shiftKey ? 32 : 16;
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const signed = edge === 'right' ? direction : -direction;
    persist(apply(widthRef.current + signed * step));
  };

  return {
    width,
    resizerProps: {
      role: 'separator',
      'aria-orientation': 'vertical',
      'aria-valuenow': width,
      'aria-valuemin': min,
      'aria-valuemax': max,
      tabIndex: 0,
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
    },
  };
}
