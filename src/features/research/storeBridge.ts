// 存储上下文桥接：优先使用 E 的 StoreProvider（合入后自动生效），否则回退 Phase 0 壳层 AppStoreContext。
// 组件也支持显式传入 store（测试与装配用）。

import type { Store } from '../../contracts';
import { useAppStore } from '../shell/AppStoreContext';

export interface ResearchStoreValue {
  store: Store;
  ready: boolean;
  error: string | null;
}

interface StoreProviderModule {
  useStore?: () => Store;
  useStoreReady?: () => boolean;
  useStoreError?: () => string | null;
  default?: unknown;
}

const providerModules = import.meta.glob(
  ['../../platform/store/StoreProvider.tsx', '../../platform/store/StoreProvider.ts'],
  { eager: true }
) as Record<string, StoreProviderModule>;

const providerModule: StoreProviderModule | null = Object.values(providerModules)[0] ?? null;

function useProviderStore(): ResearchStoreValue {
  if (providerModule && typeof providerModule.useStore === 'function') {
    try {
      const store = providerModule.useStore();
      const ready =
        typeof providerModule.useStoreReady === 'function'
          ? providerModule.useStoreReady()
          : true;
      const error =
        typeof providerModule.useStoreError === 'function'
          ? providerModule.useStoreError()
          : null;
      return { store, ready, error };
    } catch {
      // StoreProvider 尚未在 App 装配时回退壳层上下文，避免集成顺序导致白屏
    }
  }
  return useAppStore();
}

/** 组件内部使用：显式 store 优先，否则走共享上下文。 */
export function useResolvedStore(storeOverride?: Store): ResearchStoreValue {
  if (storeOverride) return { store: storeOverride, ready: true, error: null };
  return useProviderStore();
}
