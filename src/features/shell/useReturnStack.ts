// 返回栈：记录此前的页、正文位置与选中块（TECH.md §3.4 / PRD §3）

import { useCallback, useRef, useState } from 'react';
import type { Id } from '../../contracts';

export interface ReturnEntry {
  hash: string;
  scrollY: number;
  blockId?: Id;
}

export interface ReturnStack {
  depth: number;
  push(entry: ReturnEntry): void;
  pop(): ReturnEntry | undefined;
  clear(): void;
}

export function useReturnStack(): ReturnStack {
  const stackRef = useRef<ReturnEntry[]>([]);
  const [depth, setDepth] = useState(0);

  const push = useCallback((entry: ReturnEntry) => {
    stackRef.current = [...stackRef.current, entry];
    setDepth(stackRef.current.length);
  }, []);

  const pop = useCallback((): ReturnEntry | undefined => {
    const entry = stackRef.current[stackRef.current.length - 1];
    if (!entry) return undefined;
    stackRef.current = stackRef.current.slice(0, -1);
    setDepth(stackRef.current.length);
    return entry;
  }, []);

  const clear = useCallback(() => {
    stackRef.current = [];
    setDepth(0);
  }, []);

  return { depth, push, pop, clear };
}
