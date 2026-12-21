// 路由（hash）+ 返回栈 + 右栏面板状态 + NavigationApi 实现

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  PanelContext,
  type ChangePreviewRequest,
  type EvidenceRequest,
  type Id,
  type NavigationApi,
  type PanelApi,
  type PanelDescriptor,
  type Route,
} from '../../contracts';
import { useReturnStack, type ReturnEntry } from './useReturnStack';

export const DEFAULT_HASH = '#/graph';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts[0] === 'research' && parts[1]) {
    return { name: 'research', pageId: safeDecode(parts[1]) };
  }
  if (parts[0] === 'concept' && parts[1]) {
    return { name: 'concept', conceptId: safeDecode(parts[1]) };
  }
  if (parts[0] === 'graph') {
    return { name: 'graph' };
  }
  if (parts[0] === 'ask' || parts[0] === 'qa') {
    return { name: 'ask' };
  }
  if (parts[0] === 'sources') {
    return { name: 'sources' };
  }
  return { name: 'notFound', hash };
}

function getFocusedBlockId(): Id | undefined {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return undefined;
  const blockEl = active.closest<HTMLElement>('[data-block-id]');
  return blockEl?.dataset.blockId;
}

function restoreLocation(entry: ReturnEntry): void {
  try {
    window.scrollTo(0, entry.scrollY);
  } catch {
    // 测试环境或受限环境忽略滚动恢复
  }
  if (!entry.blockId) return;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-block-id]'));
  const target = candidates.find((el) => el.dataset.blockId === entry.blockId);
  if (target) {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}

export interface NavigationContextValue extends NavigationApi {
  route: Route;
  evidenceRequest: EvidenceRequest | null;
  changePreviewRequest: ChangePreviewRequest | null;
  returnStackDepth: number;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useNavigation(): NavigationContextValue {
  const value = useContext(NavigationContext);
  if (!value) {
    throw new Error('useNavigation 必须在 NavigationProvider 内使用');
  }
  return value;
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const initialHash =
    typeof window !== 'undefined' ? window.location.hash || DEFAULT_HASH : DEFAULT_HASH;
  const [route, setRoute] = useState<Route>(() => parseHash(initialHash));
  const [panel, setPanel] = useState<PanelDescriptor | null>(null);
  const [evidenceRequest, setEvidenceRequest] = useState<EvidenceRequest | null>(null);
  const [changePreviewRequest, setChangePreviewRequest] = useState<ChangePreviewRequest | null>(
    null
  );

  const {
    depth: returnStackDepth,
    push: pushReturn,
    pop: popReturn,
  } = useReturnStack();

  const suppressPushRef = useRef(false);
  const lastHashRef = useRef(initialHash);
  const scrollYRef = useRef(0);
  const pendingRestoreRef = useRef<ReturnEntry | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.location.hash) {
      window.history.replaceState(null, '', DEFAULT_HASH);
    }
    lastHashRef.current = window.location.hash || DEFAULT_HASH;
    setRoute(parseHash(lastHashRef.current));
  }, []);

  useEffect(() => {
    const onScroll = () => {
      scrollYRef.current = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextHash = window.location.hash || DEFAULT_HASH;
      if (suppressPushRef.current) {
        suppressPushRef.current = false;
      } else {
        pushReturn({
          hash: lastHashRef.current,
          scrollY: scrollYRef.current,
          blockId: getFocusedBlockId(),
        });
      }
      lastHashRef.current = nextHash;
      scrollYRef.current = 0;
      setRoute(parseHash(nextHash));
      const restore = pendingRestoreRef.current;
      if (restore) {
        pendingRestoreRef.current = null;
        window.setTimeout(() => restoreLocation(restore), 0);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [pushReturn]);

  const navigate = useCallback(
    (hash: string) => {
      if (hash === lastHashRef.current) return;
      pushReturn({
        hash: lastHashRef.current,
        scrollY: scrollYRef.current,
        blockId: getFocusedBlockId(),
      });
      suppressPushRef.current = true;
      window.location.hash = hash;
    },
    [pushReturn]
  );

  const openResearch = useCallback(
    (pageId: Id) => navigate(`#/research/${encodeURIComponent(pageId)}`),
    [navigate]
  );

  const openConcept = useCallback(
    (conceptId: Id) => navigate(`#/concept/${encodeURIComponent(conceptId)}`),
    [navigate]
  );

  const openGraph = useCallback(() => navigate('#/graph'), [navigate]);

  const openSources = useCallback(() => navigate('#/sources'), [navigate]);

  const openPanel = useCallback((next: PanelDescriptor) => {
    setPanel(next);
  }, []);

  const closePanel = useCallback(() => {
    setPanel(null);
    setEvidenceRequest(null);
    setChangePreviewRequest(null);
  }, []);

  const openEvidence = useCallback(
    (evidenceId: Id, from?: 'research' | 'graph' | 'wiki') => {
      setChangePreviewRequest(null);
      setEvidenceRequest({ evidenceId, from });
      setPanel({
        title: '旁证',
        content: createElement(
          'div',
          { className: 'placeholder-note' },
          createElement('p', null, '旁证面板占位：Agent A 将接管 EvidencePanel（摘录高亮与原文位置）。'),
          createElement('p', { className: 'mono' }, `evidenceId: ${evidenceId}`)
        ),
      });
    },
    []
  );

  const openChangePreview = useCallback((changeSetId: Id) => {
    setEvidenceRequest(null);
    setChangePreviewRequest({ changeSetId });
    setPanel({
      title: '更新预览',
      content: createElement(
        'div',
        { className: 'placeholder-note' },
        createElement('p', null, '变更预览占位：Agent D 将接管 ChangePreview。'),
        createElement('p', { className: 'mono' }, `changeSetId: ${changeSetId}`)
      ),
    });
  }, []);

  const goBack = useCallback(() => {
    const entry = popReturn();
    setPanel(null);
    setEvidenceRequest(null);
    setChangePreviewRequest(null);
    if (!entry) return;
    if (entry.hash === lastHashRef.current) {
      restoreLocation(entry);
      return;
    }
    pendingRestoreRef.current = entry;
    suppressPushRef.current = true;
    window.location.hash = entry.hash;
  }, [popReturn]);

  const navigationValue = useMemo<NavigationContextValue>(
    () => ({
      route,
      evidenceRequest,
      changePreviewRequest,
      returnStackDepth,
      openResearch,
      openConcept,
      openGraph,
      openSources,
      openEvidence,
      openChangePreview,
      closePanel,
      goBack,
    }),
    [
      route,
      evidenceRequest,
      changePreviewRequest,
      returnStackDepth,
      openResearch,
      openConcept,
      openGraph,
      openSources,
      openEvidence,
      openChangePreview,
      closePanel,
      goBack,
    ]
  );

  const panelValue = useMemo<PanelApi>(
    () => ({ panel, openPanel, closePanel }),
    [panel, openPanel, closePanel]
  );

  return (
    <NavigationContext.Provider value={navigationValue}>
      <PanelContext.Provider value={panelValue}>{children}</PanelContext.Provider>
    </NavigationContext.Provider>
  );
}
