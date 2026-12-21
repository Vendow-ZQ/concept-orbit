// 记住最近打开的概念，供问答页与图谱页的「概念」入口回到该词条。
export const DEFAULT_CONCEPT_ID = 'attention';

const STORAGE_KEY = 'concept-orbit:last-concept';

export function rememberConcept(conceptId: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, conceptId);
  } catch {
    // 隐私模式等场景下忽略写入失败
  }
}

export function readLastConceptId(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || DEFAULT_CONCEPT_ID;
  } catch {
    return DEFAULT_CONCEPT_ID;
  }
}
