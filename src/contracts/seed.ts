// 知引 Concept Orbit · 种子数据契约（TECH.md §3.4）

import type {
  Concept,
  Evidence,
  Relation,
  ResearchPage,
  SessionState,
  Source,
} from './types';

export interface SeedBundle {
  sources: Source[];
  evidences: Evidence[];
  concepts: Concept[];
  relations: Relation[];
  pages: ResearchPage[];
  session: SessionState;
}
