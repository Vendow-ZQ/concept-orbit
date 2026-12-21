// 读取图谱所需的只读数据，并监听 STORE_CHANGED_EVENT 在确认新增关系后重新查询。

import { useEffect, useState } from 'react';
import {
  STORE_CHANGED_EVENT,
  type Concept,
  type Evidence,
  type Relation,
  type ResearchPage,
  type Source,
  type Store,
} from '../../contracts';

export interface GraphStoreData {
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  sources: Source[];
  pages: ResearchPage[];
}

export interface GraphStoreDataState {
  data: GraphStoreData;
  loading: boolean;
  error: string | null;
}

const EMPTY_DATA: GraphStoreData = {
  concepts: [],
  relations: [],
  evidences: [],
  sources: [],
  pages: [],
};

export function useGraphStoreData(store: Store | null): GraphStoreDataState {
  const [state, setState] = useState<GraphStoreDataState>({
    data: EMPTY_DATA,
    loading: true,
    error: null,
  });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!store) {
      setState({
        data: EMPTY_DATA,
        loading: false,
        error: '未找到存储上下文，请传入 store 或包裹 GraphStoreProvider',
      });
      return;
    }
    if (typeof window === 'undefined') return;
    const onChanged = () => setVersion((v) => v + 1);
    window.addEventListener(STORE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(STORE_CHANGED_EVENT, onChanged);
  }, [store]);

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    Promise.all([
      store.getConcepts(),
      store.getRelations(),
      store.getEvidence(),
      store.getSources(),
      store.getPages(),
    ])
      .then(([concepts, relations, evidences, sources, pages]) => {
        if (cancelled) return;
        setState({
          data: { concepts, relations, evidences, sources, pages },
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          data: EMPTY_DATA,
          loading: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [store, version]);

  return state;
}
