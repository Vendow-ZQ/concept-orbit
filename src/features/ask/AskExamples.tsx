// 问答页冷启动示例：两行缓慢反向滚动的概念标签，悬停暂停并支持滚轮 / 拖拽横向滚动。
import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

export const ASK_EXAMPLES = [
  '什么是 SGLang？',
  '什么是 KV Cache？',
  '什么是 Attention？',
  '什么是 Softmax？',
  '什么是 RoPE？',
  '什么是 RMSNorm？',
  '什么是 SwiGLU？',
  '什么是 BPE？',
  '什么是 Perplexity？',
  '什么是 RLHF？',
  '什么是奖励模型？',
  '什么是 Bradley-Terry 偏好模型？',
  '什么是策略梯度？',
  '什么是量化？',
  '什么是分块缩放？',
  '什么是混合精度训练？',
  '什么是 HBM？',
  '什么是内存墙？',
  '什么是 Tensor Core？',
  '什么是存储层次？',
  '什么是 Kernel 优化？',
  '什么是 Triton？',
  '什么是 NVLink？',
  '什么是 FLOPs？',
];

interface RowProps {
  items: string[];
  direction: 1 | -1;
  onPick: (example: string) => void;
}

function ExampleRow({ items, direction, onPick }: RowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const dragRef = useRef<{ startX: number; startLeft: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const half = (): number => el.scrollWidth / 2;
    if (direction === -1) el.scrollLeft = half();

    let raf = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(now - last, 48);
      last = now;
      if (!pausedRef.current && !dragRef.current) {
        const step = (dt / 1000) * 20 * direction;
        let next = el.scrollLeft + step;
        const halfWidth = half();
        if (halfWidth > 0) {
          if (next >= halfWidth) next -= halfWidth;
          else if (next < 0) next += halfWidth;
        }
        el.scrollLeft = next;
      }
      raf = window.requestAnimationFrame(tick);
    };
    if (!reduceMotion) raf = window.requestAnimationFrame(tick);

    const onWheel = (event: WheelEvent): void => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        el.scrollLeft += event.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.cancelAnimationFrame(raf);
      el.removeEventListener('wheel', onWheel);
    };
  }, [direction]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const el = rowRef.current;
    if (!el) return;
    // 不在这里捕获指针，否则按钮收不到 click；只有真正开始拖动时才捕获。
    dragRef.current = { startX: event.clientX, startLeft: el.scrollLeft, moved: false };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const el = rowRef.current;
    const drag = dragRef.current;
    if (!el || !drag) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 4) {
      drag.moved = true;
      if (!el.hasPointerCapture(event.pointerId)) el.setPointerCapture(event.pointerId);
    }
    if (drag.moved) el.scrollLeft = drag.startLeft - dx;
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const el = rowRef.current;
    if (el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
    suppressClickRef.current = Boolean(dragRef.current?.moved);
    dragRef.current = null;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  };

  return (
    <div
      ref={rowRef}
      className="ask-examples__row"
      onPointerEnter={() => {
        pausedRef.current = true;
      }}
      onPointerLeave={() => {
        pausedRef.current = false;
        dragRef.current = null;
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="ask-examples__track">
        {[0, 1].map((copy) =>
          items.map((example) => (
            <button
              key={`${copy}-${example}`}
              type="button"
              tabIndex={copy === 1 ? -1 : undefined}
              aria-hidden={copy === 1 || undefined}
              onClick={(event) => {
                if (suppressClickRef.current) {
                  event.preventDefault();
                  return;
                }
                onPick(example);
              }}
            >
              {example}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export function AskExamples({ onPick }: { onPick: (example: string) => void }) {
  const half = Math.ceil(ASK_EXAMPLES.length / 2);
  const first = ASK_EXAMPLES.slice(0, half);
  const second = ASK_EXAMPLES.slice(half);
  return (
    <div className="ask-examples" aria-label="冷启动示例">
      <ExampleRow items={first} direction={1} onPick={onPick} />
      <ExampleRow items={second} direction={-1} onPick={onPick} />
    </div>
  );
}
