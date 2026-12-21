// 研究页阅读位置与选中块记忆：离开页面再返回（含 goBack）时恢复

import type { Id } from '../../contracts';

export interface PageLocation {
  scrollY: number;
  blockId?: Id;
}

const locations = new Map<Id, PageLocation>();

export function savePageLocation(pageId: Id, location: PageLocation): void {
  locations.set(pageId, { ...location });
}

export function readPageLocation(pageId: Id): PageLocation | undefined {
  const entry = locations.get(pageId);
  return entry ? { ...entry } : undefined;
}

export function clearPageLocationMemory(): void {
  locations.clear();
}
