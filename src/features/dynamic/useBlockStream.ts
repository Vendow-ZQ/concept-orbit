// 知引 Concept Orbit · 运行中块事件流 hook
// 封装 StreamState：消费 GenerationSource 的 AsyncIterable<BlockEvent>，支持取消与交互态温度。

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createStreamState,
  type BlockEvent,
  type GenerationAction,
  type GenerationContext,
  type GenerationSource,
  type Id,
  type InteractionState,
  type RuntimeBlock,
  type StreamState,
} from '../../contracts';
import { clampTemperatureRange } from './softmax';
import { cancelRequest, reduceBlockEvent, startRequest } from './streamReducer';

export interface BlockStreamApi {
  blocks: RuntimeBlock[];
  interactions: InteractionState;
  error: string | null;
  activeRequestId: Id | null;
  origin: GenerationSource['origin'] | null;
  /** 启动一次生成；返回的 Promise 在事件流结束或取消后 resolve */
  start(source: GenerationSource, action: GenerationAction, ctx: GenerationContext): Promise<void>;
  cancel(): void;
  setTemperature(blockId: Id, value: number): void;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === 'string' && error ? error : '生成过程中发生错误';
}

export function useBlockStream(): BlockStreamApi {
  const [state, setState] = useState<StreamState>(() => createStreamState());
  const [interactions, setInteractions] = useState<InteractionState>({});
  const [origin, setOrigin] = useState<GenerationSource['origin'] | null>(null);

  const activeRequestRef = useRef<Id | null>(null);
  const runTokenRef = useRef(0);
  const iteratorRef = useRef<AsyncIterator<BlockEvent> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runTokenRef.current += 1;
      activeRequestRef.current = null;
    };
  }, []);

  const start = useCallback(
    (source: GenerationSource, action: GenerationAction, ctx: GenerationContext): Promise<void> => {
      const token = runTokenRef.current + 1;
      runTokenRef.current = token;
      const previousRequestId = activeRequestRef.current;
      activeRequestRef.current = null;

      // 立刻清空上一轮草稿，并把旧请求标记为已取消；首个事件的 requestId 到达后再 startRequest。
      if (mountedRef.current) {
        setOrigin(source.origin);
        setState((prev) => {
          const cleared = previousRequestId ? cancelRequest(prev, previousRequestId) : prev;
          return {
            ...createStreamState(),
            cancelledRequestIds: cleared.cancelledRequestIds,
          };
        });
      }

      return (async () => {
        let iterator: AsyncIterator<BlockEvent>;
        try {
          iterator = source.run(action, ctx)[Symbol.asyncIterator]();
        } catch (error) {
          if (mountedRef.current && token === runTokenRef.current) {
            setState((prev) => ({ ...prev, error: toErrorMessage(error) }));
          }
          return;
        }
        iteratorRef.current = iterator;
        let initialized = false;
        let requestId: Id | null = null;

        try {
          while (true) {
            const result = await iterator.next();
            if (!mountedRef.current || token !== runTokenRef.current) break;
            if (result.done) break;

            const event = result.value;
            if (!initialized) {
              initialized = true;
              requestId = event.requestId;
              activeRequestRef.current = requestId;
              setState((prev) => reduceBlockEvent(startRequest(prev, event.requestId), event));
            } else {
              setState((prev) => reduceBlockEvent(prev, event));
            }

            if (event.type === 'run.done' || event.type === 'run.error') {
              activeRequestRef.current = null;
            }
          }
        } catch (error) {
          if (mountedRef.current && token === runTokenRef.current) {
            activeRequestRef.current = null;
            setState((prev) => ({
              ...prev,
              activeRequestId: null,
              error: toErrorMessage(error),
            }));
          }
        } finally {
          if (token === runTokenRef.current && activeRequestRef.current === requestId) {
            activeRequestRef.current = null;
          }
          if (iteratorRef.current === iterator) {
            iteratorRef.current = null;
          }
        }
      })();
    },
    []
  );

  const cancel = useCallback(() => {
    runTokenRef.current += 1;
    const requestId = activeRequestRef.current;
    activeRequestRef.current = null;

    const iterator = iteratorRef.current;
    iteratorRef.current = null;
    if (iterator && typeof iterator.return === 'function') {
      try {
        const closing = iterator.return();
        if (closing && typeof closing.catch === 'function') closing.catch(() => undefined);
      } catch {
        // 迭代器已结束，忽略
      }
    }

    if (!mountedRef.current) return;
    setState((prev) => {
      const id = requestId ?? prev.activeRequestId;
      return id ? cancelRequest(prev, id) : prev;
    });
  }, []);

  const setTemperature = useCallback((blockId: Id, value: number) => {
    if (!Number.isFinite(value)) return;
    const next = clampTemperatureRange(value);
    setInteractions((prev) => ({
      ...prev,
      [blockId]: { ...prev[blockId], temperature: next },
    }));
  }, []);

  const blocks = useMemo(() => Object.values(state.blocks), [state.blocks]);

  return {
    blocks,
    interactions,
    error: state.error,
    activeRequestId: state.activeRequestId,
    origin,
    start,
    cancel,
    setTemperature,
  };
}
