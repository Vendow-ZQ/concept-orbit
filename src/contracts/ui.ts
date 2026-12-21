// 知引 Concept Orbit · 跨 feature UI 契约（TECH.md §3.4）

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { InteractionState } from './events';
import type { Block, ExperimentParams, Id } from './types';

export interface NavigationApi {
  openResearch(pageId: Id): void;
  openConcept(conceptId: Id): void;
  openGraph(): void;
  openSources(): void;
  openEvidence(evidenceId: Id, from?: 'research' | 'graph' | 'wiki'): void;
  openChangePreview(changeSetId: Id): void;
  closePanel(): void;
  goBack(): void; // 返回栈：恢复页、正文位置、选中块
}

export interface BlockRendererProps {
  blocks: Block[];
  interactions: InteractionState;
  onInteractionChange(blockId: Id, patch: { temperature?: number }): void;
  onKeep(block: Block, runtime: { params?: ExperimentParams; observation?: string }): void;
  onEditText(blockId: Id, text: string): void;
  onOpenConcept(conceptId: Id): void;
  onOpenEvidence(evidenceId: Id): void;
  onOpenChangePreview?(changeSetId: Id): void;
}

// ---- 路由（hash）----

export type Route =
  | { name: 'research'; pageId: Id }
  | { name: 'concept'; conceptId: Id }
  | { name: 'graph' }
  | { name: 'ask' }
  | { name: 'sources' }
  | { name: 'notFound'; hash: string };

export interface EvidenceRequest {
  evidenceId: Id;
  from?: 'research' | 'graph' | 'wiki';
}

export interface ChangePreviewRequest {
  changeSetId: Id;
}

// ---- 右栏面板协议 ----

export interface PanelDescriptor {
  title: string;
  content: ReactNode;
}

export interface PanelApi {
  panel: PanelDescriptor | null;
  openPanel(panel: PanelDescriptor): void;
  closePanel(): void;
}

export const PanelContext = createContext<PanelApi | null>(null);

export function usePanel(): PanelApi {
  const api = useContext(PanelContext);
  if (!api) {
    throw new Error('usePanel 必须在 NavigationProvider / AppShell 内使用');
  }
  return api;
}
