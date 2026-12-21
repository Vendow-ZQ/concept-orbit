// Phase 0 壳层存储上下文：先用 MemoryStore + seedIfEmpty 跑通空壳。
// Agent E 在 feat/e-store 中提供 IdbStore 与 StoreProvider 后，由 Agent 0 在 App 中替换装配。

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Store } from '../../contracts';
import { MemoryStore } from '../../platform/store/memoryStore';
import { seedIfEmpty } from '../../platform/store/seedIfEmpty';
import { seedBundle } from '../../seed';

interface AppStoreValue {
  store: Store;
  ready: boolean;
  error: string | null;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const store = useMemo<Store>(() => new MemoryStore(), []);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    seedIfEmpty(store, seedBundle)
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const value = useMemo<AppStoreValue>(() => ({ store, ready, error }), [store, ready, error]);
  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const value = useContext(AppStoreContext);
  if (!value) {
    throw new Error('useAppStore 必须在 AppStoreProvider 内使用');
  }
  return value;
}
