// 监听 STORE_CHANGED_EVENT 自动重查的轻量查询 hook。

import { useCallback, useEffect, useState } from 'react';
import { STORE_CHANGED_EVENT } from '../../contracts';
import { useWikiStore } from './storeBridge';

export interface StoreQueryState<T> {
  data: T;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useStoreQuery<T>(
  query: () => Promise<T>,
  deps: unknown[],
  initial: T
): StoreQueryState<T> {
  const { store, ready } = useWikiStore();
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    query()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // 依赖由调用方显式传入，加上 store / ready / tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, ready, tick, ...deps]);

  useEffect(() => {
    const onChange = () => setTick((value) => value + 1);
    window.addEventListener(STORE_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(STORE_CHANGED_EVENT, onChange);
  }, []);

  return { data, loading, error, reload };
}
