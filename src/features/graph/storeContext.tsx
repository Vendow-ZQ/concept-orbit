// 图谱读取 store 的注入点：优先使用 props.store，其次使用 GraphStoreProvider 上下文。

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { Store } from '../../contracts';

const GraphStoreContext = createContext<Store | null>(null);

export interface GraphStoreProviderProps {
  store: Store;
  children: ReactNode;
}

export function GraphStoreProvider({ store, children }: GraphStoreProviderProps) {
  return <GraphStoreContext.Provider value={store}>{children}</GraphStoreContext.Provider>;
}

export function useResolvedGraphStore(storeOverride?: Store): Store | null {
  const contextStore = useContext(GraphStoreContext);
  return storeOverride ?? contextStore;
}
