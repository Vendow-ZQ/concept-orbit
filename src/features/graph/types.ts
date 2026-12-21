// 图谱模块内部类型：与契约 Relation/Concept 对齐，只增加布局与展示所需字段。

import type { Id, RelationKind } from '../../contracts';

export type RelationFilter = 'all' | RelationKind;

export type EdgeDirection = 'incoming' | 'outgoing' | 'undirected' | 'lateral';

export interface GraphNode {
  id: Id;
  name: string;
  aliases: string[];
  isCenter: boolean;
  /** 布局坐标，以中心概念为原点 */
  x: number;
  y: number;
  radius: number;
  zone: RelationKind | 'center';
  degree: number;
}

export interface GraphEdge {
  id: Id;
  relationId: Id;
  from: Id;
  to: Id;
  kind: RelationKind;
  evidenceIds: Id[];
  manualReason?: string;
  origin: 'seed' | 'user';
  /**
   * 相对当前中心的方向：
   * - outgoing: 中心 → 邻居
   * - incoming: 邻居 → 中心
   * - undirected: related 无向
   * - lateral: 两个一跳邻居之间的关系
   */
  direction: EdgeDirection;
}

export interface ResolvedEvidence {
  id: Id;
  quote: string;
  course: string;
  sourceId: Id;
  sourceTitle: string;
  segmentId: Id;
  segmentLabel: string;
  missing: boolean;
}

export interface UsageItem {
  evidenceId: Id;
  quote: string;
  course: string;
  sourceId: Id;
  sourceTitle: string;
  segmentId: Id;
  segmentLabel: string;
  pageIds: Id[];
  pageTitles: string[];
  missing: boolean;
}
