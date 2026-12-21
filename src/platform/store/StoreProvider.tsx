// 知引 Concept Orbit · 存储 Provider（TECH.md §3.3）
// 初始化 IdbStore 并写入种子；失败自动降级为 MemoryStore 并在界面提示。
// 暴露 useStore / useStoreQuery（监听 STORE_CHANGED_EVENT 重新查询）/ storeReady 状态。

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { DependencyList, ReactNode } from 'react';
import { STORE_CHANGED_EVENT, type SeedBundle, type Store } from '../../contracts';
import { IdbStore } from './idbStore';
import { MemoryStore } from './memoryStore';
import { seedIfEmpty, syncSeed } from './seedIfEmpty';

export interface StoreContextValue {
  store: Store;
  ready: boolean;
  usingFallback: boolean;
  error: string | null;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export interface StoreProviderProps {
  seed: SeedBundle;
  children: ReactNode;
  /** 测试/扩展用：自定义主存储工厂，默认 new IdbStore() */
  createIdbStore?: () => Store;
  /** 测试/扩展用：自定义降级存储工厂，默认 new MemoryStore() */
  createFallbackStore?: () => Store;
}

async function initializeStore(
  initial: Store,
  seed: SeedBundle,
  createFallbackStore?: () => Store
): Promise<StoreContextValue> {
  try {
    await seedIfEmpty(initial, seed);
    await syncSeed(initial, seed);
    return { store: initial, ready: true, usingFallback: false, error: null };
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    const fallback = createFallbackStore ? createFallbackStore() : new MemoryStore();
    try {
      await seedIfEmpty(fallback, seed);
      await syncSeed(fallback, seed);
    } catch {
      // 内存实现不应失败；若种子数据非法仍允许界面以降级态继续
    }
    return { store: fallback, ready: true, usingFallback: true, error };
  }
}

export function StoreProvider({
  seed,
  children,
  createIdbStore,
  createFallbackStore,
}: StoreProviderProps) {
  const [initial] = useState<Store>(() =>
    createIdbStore ? createIdbStore() : new IdbStore()
  );
  const [value, setValue] = useState<StoreContextValue>(() => ({
    store: initial,
    ready: false,
    usingFallback: false,
    error: null,
  }));
  const initRef = useRef<Promise<StoreContextValue> | null>(null);

  useEffect(() => {
    if (!initRef.current) {
      initRef.current = initializeStore(initial, seed, createFallbackStore);
    }
    let cancelled = false;
    void initRef.current.then((next) => {
      if (!cancelled) setValue(next);
    });
    return () => {
      cancelled = true;
    };
  }, [initial, seed, createFallbackStore]);

  return (
    <StoreContext.Provider value={value}>
      {value.usingFallback && (
        <div
          role="alert"
          data-testid="store-fallback-notice"
          style={{
            padding: '8px 16px',
            background: 'var(--surface)',
            color: 'var(--danger)',
            borderBottom: '1px solid var(--border)',
            fontSize: 13,
          }}
        >
          浏览器 IndexedDB 不可用，已降级为内存存储：本次会话可正常使用，但刷新页面后数据不会保留。
          {value.error ? `（${value.error}）` : ''}
        </div>
      )}
      {children}
    </StoreContext.Provider>
  );
}

function useStoreContext(): StoreContextValue {
  const value = useContext(StoreContext);
  if (!value) {
    throw new Error('useStore 必须在 StoreProvider 内使用');
  }
  return value;
}

export function useStore(): Store {
  return useStoreContext().store;
}

/** 存储是否已初始化完成（含种子写入/降级完成） */
export function useStoreReady(): boolean {
  return useStoreContext().ready;
}

export function useStoreStatus(): StoreContextValue {
  return useStoreContext();
}

export interface StoreQueryResult<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  refresh: () => void;
}

/**
 * 在组件中查询 Store；Store 写操作触发 STORE_CHANGED_EVENT 后自动重新查询。
 * fn 通过 ref 保存最新引用，依赖变化由 deps 控制。
 */
export function useStoreQuery<T>(
  query: (store: Store) => Promise<T>,
  deps: DependencyList = []
): StoreQueryResult<T> {
  const { store, ready } = useStoreContext();
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [version, setVersion] = useState(0);
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    const onChanged = () => setVersion((v) => v + 1);
    window.addEventListener(STORE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(STORE_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    queryRef
      .current(store)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, ready, version, ...deps]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  return { data, loading, error, refresh };
}
