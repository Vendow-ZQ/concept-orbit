// 图谱组件桥接：通过 features/graph 的 index.ts 使用 B 的 LocalGraph / RelationList。
// 当前分支尚未合入 features/graph 时给出明确占位提示，不重复实现图布局与关系列表内部逻辑。

import type { ComponentType } from 'react';
import type { Id, Store } from '../../contracts';

export interface GraphComponentProps {
  conceptId: Id;
  onOpenConcept?: (conceptId: Id) => void;
  onOpenEvidence?: (evidenceId: Id) => void;
  store?: Store;
}

interface GraphModule {
  LocalGraph?: ComponentType<GraphComponentProps>;
  RelationList?: ComponentType<GraphComponentProps>;
  default?: unknown;
}

const graphModules = import.meta.glob(['../graph/index.ts', '../graph/index.tsx'], {
  eager: true,
}) as Record<string, GraphModule>;

const graphModule: GraphModule | null = Object.values(graphModules)[0] ?? null;

export const hasGraphModule = Boolean(graphModule);

function GraphUnavailable({ label }: { label: string }) {
  return (
    <div className="research-notice" role="status">
      {label}组件尚未加载（等待 features/graph 合入后自动启用）。
    </div>
  );
}

function FallbackLocalGraph() {
  return <GraphUnavailable label="局部图" />;
}

function FallbackRelationList() {
  return <GraphUnavailable label="关系列表" />;
}

export const LocalGraph: ComponentType<GraphComponentProps> =
  graphModule?.LocalGraph ?? FallbackLocalGraph;

export const RelationList: ComponentType<GraphComponentProps> =
  graphModule?.RelationList ?? FallbackRelationList;
