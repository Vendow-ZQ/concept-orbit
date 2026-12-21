// features/graph 对外出口：只导出局部图、关系列表、边证据及纯函数/类型。

export { LocalGraph } from './LocalGraph';
export type { LocalGraphProps } from './LocalGraph';
export { RelationList } from './RelationList';
export type { RelationListProps } from './RelationList';
export { EdgeEvidence } from './EdgeEvidence';
export type { EdgeEvidenceProps } from './EdgeEvidence';

export { GraphStoreProvider } from './storeContext';
export type { GraphStoreProviderProps } from './storeContext';

export {
  useNeighborhood,
  computeNeighborhood,
  dedupeRelations,
  computeUsages,
  getSharedFilter,
  setSharedFilter,
} from './useNeighborhood';
export type { NeighborhoodResult, NeighborhoodComputation } from './useNeighborhood';

export {
  computeLayout,
  computeEdgeGeometry,
  estimateLabelWidth,
  CENTER_RADIUS,
  NODE_RADIUS,
} from './layout';
export type {
  LayoutInput,
  LayoutNode,
  LayoutEdgeInput,
  LayoutNodeInput,
  LayoutResult,
  LayoutBounds,
  EdgeGeometry,
} from './layout';

export { describeRelation, resolveEvidences } from './relationText';
export { RELATION_COLORS, RELATION_KIND_LABEL, RELATION_FILTERS } from './colors';
export type {
  RelationFilter,
  EdgeDirection,
  GraphNode,
  GraphEdge,
  ResolvedEvidence,
  UsageItem,
} from './types';
