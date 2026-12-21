// Store 访问适配：优先使用 props / 上层 WikiStoreProvider；
// 在 AppShell 内未显式注入时，回退到壳层当前的 AppStoreContext（MemoryStore / 后续 StoreProvider 由 Agent 0 装配）。

import { createContext, useContext, type ReactNode } from 'react';
import type { Store } from '../../contracts';
import { useAppStore } from '../shell/AppStoreContext';

export interface WikiStoreValue {
  store: Store;
  ready: boolean;
}

const WikiStoreContext = createContext<WikiStoreValue | null>(null);

export function WikiStoreProvider({
  store,
  ready = true,
  children,
}: {
  store: Store;
  ready?: boolean;
  children: ReactNode;
}) {
  return <WikiStoreContext.Provider value={{ store, ready }}>{children}</WikiStoreContext.Provider>;
}

export function useOptionalWikiStore(): WikiStoreValue | null {
  return useContext(WikiStoreContext);
}

export function useWikiStore(): WikiStoreValue {
  const value = useContext(WikiStoreContext);
  if (!value) {
    throw new Error('useWikiStore 必须在 WikiStoreProvider 内使用');
  }
  return value;
}

// Agent E 的 StoreProvider 合并后优先使用其 useStore / useStoreReady；
// 未合并时回退到壳层 AppStoreContext（当前为 MemoryStore）。
const platformStoreModules = import.meta.glob('../../platform/store/StoreProvider.tsx', {
  eager: true,
});
const platformStoreHooks = platformStoreModules['../../platform/store/StoreProvider.tsx'] as
  | { useStore?: () => Store; useStoreReady?: () => boolean }
  | undefined;

function PlatformStoreBridge({ children }: { children: ReactNode }) {
  if (!platformStoreHooks?.useStore) throw new Error('platform StoreProvider 不可用');
  const store = platformStoreHooks.useStore();
  const ready = platformStoreHooks.useStoreReady ? platformStoreHooks.useStoreReady() : true;
  return (
    <WikiStoreProvider store={store} ready={ready}>
      {children}
    </WikiStoreProvider>
  );
}

function ShellStoreBridge({ children }: { children: ReactNode }) {
  const { store, ready } = useAppStore();
  return (
    <WikiStoreProvider store={store} ready={ready}>
      {children}
    </WikiStoreProvider>
  );
}

function StoreBridge({ children }: { children: ReactNode }) {
  if (platformStoreHooks?.useStore) return <PlatformStoreBridge>{children}</PlatformStoreBridge>;
  return <ShellStoreBridge>{children}</ShellStoreBridge>;
}

/** 顶层组件统一入口：显式 store > 上层 WikiStoreProvider > 壳层 AppStoreContext。 */
export function WikiStoreBoundary({
  store,
  ready,
  children,
}: {
  store?: Store;
  ready?: boolean;
  children: ReactNode;
}) {
  const existing = useOptionalWikiStore();
  if (store) {
    return (
      <WikiStoreProvider store={store} ready={ready ?? true}>
        {children}
      </WikiStoreProvider>
    );
  }
  if (existing) return <>{children}</>;
  return <StoreBridge>{children}</StoreBridge>;
}
