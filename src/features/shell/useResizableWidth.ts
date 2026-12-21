// 可拖拽边栏宽度：指针拖拽 + 键盘方向键微调，宽度写入 localStorage 以便跨刷新保留。
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';

export interface ResizableWidthOptions {
  storageKey: string;
  defaultWidth: number;
  min: number;
  max: number | (() => number);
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
  return Math.min(Math.max(min, max), Math.max(min, value));
}

function resolveMax(max: number | (() => number)): number {
  const value = typeof max === 'function' ? max() : max;
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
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
}: ResizableWidthOptions): { width: number; dragging: boolean; resizerProps: ResizerProps } {
  const maxRef = useRef(max);
  maxRef.current = max;
  const resolve = useCallback((): number => Math.max(min, resolveMax(maxRef.current)), [min]);
  const [width, setWidth] = useState(() => readStoredWidth(storageKey, defaultWidth, min, resolve()));
  const [dragging, setDragging] = useState(false);
  const widthRef = useRef(width);
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  // 视口变化时把宽度收回到上限以内（例如屏幕 1/3 变小）
  useEffect(() => {
    const onResize = (): void => {
      setWidth((previous) => {
        const next = clamp(previous, min, resolve());
        widthRef.current = next;
        return next;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [min, resolve]);

  const apply = useCallback(
    (value: number): number => {
      const next = clamp(Math.round(value), min, resolve());
      widthRef.current = next;
      setWidth(next);
      return next;
    },
    [min, resolve]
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
    setDragging(true);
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
    setDragging(false);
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
    dragging,
    resizerProps: {
      role: 'separator',
      'aria-orientation': 'vertical',
      'aria-valuenow': width,
      'aria-valuemin': min,
      'aria-valuemax': resolve(),
      tabIndex: 0,
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
    },
  };
}
