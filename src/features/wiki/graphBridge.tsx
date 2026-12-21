// 关系视图桥接：优先加载 Agent B 的 features/graph（LocalGraph + RelationList）；
// 若该 feature 尚未合并，则使用内置的确定性一跳 SVG 图与等价关系列表作为回退，保证 Wiki 可用。

import { useEffect, useMemo, useState, type ComponentType } from 'react';
import type { Concept, Id, Relation, RelationKind } from '../../contracts';
import { useWikiStore } from './storeBridge';
import { useStoreQuery } from './useStoreQuery';

export interface WikiGraphProps {
  conceptId: Id;
  onOpenConcept: (conceptId: Id) => void;
  onOpenEvidence: (evidenceId: Id) => void;
}

interface GraphModule {
  LocalGraph?: ComponentType<WikiGraphProps>;
  RelationList?: ComponentType<WikiGraphProps>;
}

const KIND_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

const KIND_ORDER: Record<RelationKind, number> = { prereq: 0, applies: 1, related: 2 };

interface Neighborhood {
  center?: Concept;
  concepts: Concept[];
  relations: Relation[];
  neighbors: Array<{ concept: Concept; relation: Relation; direction: 'out' | 'in' | 'both' }>;
}

function useNeighborhood(conceptId: Id): Neighborhood {
  const { store } = useWikiStore();
  const query = useStoreQuery(
    async () => {
      const [concepts, relations] = await Promise.all([store.getConcepts(), store.getRelations()]);
      return { concepts, relations };
    },
    [store, conceptId],
    { concepts: [] as Concept[], relations: [] as Relation[] }
  );

  return useMemo(() => {
    const conceptById = new Map(query.data.concepts.map((concept) => [concept.id, concept]));
    const center = conceptById.get(conceptId);
    const touching = query.data.relations.filter(
      (relation) => relation.from === conceptId || relation.to === conceptId
    );
    const neighbors: Neighborhood['neighbors'] = [];
    const seen = new Set<Id>();
    for (const relation of touching) {
      const otherId = relation.from === conceptId ? relation.to : relation.from;
      const other = conceptById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      seen.add(otherId);
      const direction =
        relation.kind === 'related'
          ? 'both'
          : relation.from === conceptId
            ? 'out'
            : 'in';
      neighbors.push({ concept: other, relation, direction });
    }
    neighbors.sort(
      (a, b) =>
        KIND_ORDER[a.relation.kind] - KIND_ORDER[b.relation.kind] ||
        a.concept.name.localeCompare(b.concept.name)
    );
    return { center, concepts: query.data.concepts, relations: touching, neighbors };
  }, [query.data, conceptId]);
}

function edgeDescription(center: Concept, neighbor: Concept, relation: Relation): string {
  if (relation.kind === 'related') return `${center.name} ↔ ${neighbor.name}（相关）`;
  if (relation.kind === 'prereq') {
    return relation.from === center.id
      ? `${center.name} → ${neighbor.name}（${neighbor.name} 依赖 ${center.name}）`
      : `${neighbor.name} → ${center.name}（${center.name} 依赖 ${neighbor.name}）`;
  }
  return relation.from === center.id
    ? `${center.name} → ${neighbor.name}（${center.name} 用于 ${neighbor.name}）`
    : `${neighbor.name} → ${center.name}（${neighbor.name} 用于 ${center.name}）`;
}

function FallbackGraph({ conceptId, onOpenConcept, onOpenEvidence }: WikiGraphProps) {
  const neighborhood = useNeighborhood(conceptId);
  const { center, neighbors, relations } = neighborhood;

  if (!center) {
    return <p className="wiki-muted">未找到概念，无法展开局部图。</p>;
  }

  const width = 520;
  const height = 320;
  const cx = width / 2;
  const cy = height / 2;
  const radius = 112;
  const positions = new Map<Id, { x: number; y: number }>();
  positions.set(center.id, { x: cx, y: cy });
  neighbors.forEach((neighbor, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(neighbors.length, 1);
    positions.set(neighbor.concept.id, {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  });

  const usedEvidenceIds = Array.from(new Set(relations.flatMap((relation) => relation.evidenceIds)));

  return (
    <div className="wiki-graph">
      <div className="wiki-graph__canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${center.name} 的一跳局部图`}
          className="wiki-graph__svg"
        >
          <defs>
            <marker
              id="wiki-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" className="wiki-graph__arrow" />
            </marker>
          </defs>
          {neighbors.map(({ concept: neighbor, relation }) => {
            const from = positions.get(relation.from) ?? positions.get(center.id)!;
            const to = positions.get(relation.to) ?? positions.get(center.id)!;
            const directed = relation.kind !== 'related';
            const labelX = (from.x + to.x) / 2;
            const labelY = (from.y + to.y) / 2 - 6;
            const evidenceId = relation.evidenceIds[0];
            const activate = (): void => {
              if (evidenceId) onOpenEvidence(evidenceId);
              else onOpenConcept(neighbor.id);
            };
            return (
              <g
                key={relation.id}
                className={`wiki-graph__edge wiki-graph__edge--${relation.kind}`}
                role="button"
                tabIndex={0}
                aria-label={`${edgeDescription(center, neighbor, relation)}，点击查看证据`}
                onClick={activate}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    activate();
                  }
                }}
              >
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  markerEnd={directed ? 'url(#wiki-arrow)' : undefined}
                  className="wiki-graph__edge-line"
                />
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  className="wiki-graph__edge-hit"
                />
                <text x={labelX} y={labelY} textAnchor="middle" className="wiki-graph__edge-label">
                  {KIND_LABEL[relation.kind]}
                </text>
              </g>
            );
          })}
          {neighbors.map(({ concept: neighbor }) => {
            const position = positions.get(neighbor.id)!;
            return (
              <g
                key={neighbor.id}
                className="wiki-graph__node"
                role="button"
                tabIndex={0}
                aria-label={`打开概念 ${neighbor.name}`}
                transform={`translate(${position.x} ${position.y})`}
                onClick={() => onOpenConcept(neighbor.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onOpenConcept(neighbor.id);
                  }
                }}
              >
                <circle r={26} className="wiki-graph__node-circle" />
                <text textAnchor="middle" dy="4" className="wiki-graph__node-label">
                  {neighbor.name.length > 7 ? `${neighbor.name.slice(0, 6)}…` : neighbor.name}
                </text>
              </g>
            );
          })}
          <g
            className="wiki-graph__node wiki-graph__node--center"
            transform={`translate(${cx} ${cy})`}
            aria-label={`当前概念 ${center.name}`}
          >
            <circle r={32} className="wiki-graph__node-circle" />
            <text textAnchor="middle" dy="4" className="wiki-graph__node-label">
              {center.name.length > 8 ? `${center.name.slice(0, 7)}…` : center.name}
            </text>
          </g>
        </svg>
      </div>

      <div className="wiki-relation-list" aria-label="关系列表">
        {(['prereq', 'applies', 'related'] as RelationKind[]).map((kind) => {
          const group = neighbors.filter((item) => item.relation.kind === kind);
          if (group.length === 0) return null;
          return (
            <div key={kind} className="wiki-relation-group">
              <h4>
                {KIND_LABEL[kind]}（{group.length}）
              </h4>
              <ul>
                {group.map(({ concept: neighbor, relation }) => (
                  <li key={relation.id} className="wiki-relation-item">
                    <button
                      type="button"
                      className="wiki-link-btn"
                      onClick={() => onOpenConcept(neighbor.id)}
                    >
                      {edgeDescription(center, neighbor, relation)}
                    </button>
                    {relation.manualReason ? (
                      <span className="wiki-muted wiki-small"> · {relation.manualReason}</span>
                    ) : null}
                    <div className="wiki-evidence-buttons">
                      {relation.evidenceIds.length === 0 ? (
                        <span className="wiki-muted wiki-small">暂无证据</span>
                      ) : (
                        relation.evidenceIds.map((evidenceId) => (
                          <button
                            key={evidenceId}
                            type="button"
                            className="wiki-chip wiki-chip--button"
                            onClick={() => onOpenEvidence(evidenceId)}
                          >
                            证据 {evidenceId}
                          </button>
                        ))
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {neighbors.length === 0 ? <p className="wiki-muted">暂无已确认的关系。</p> : null}
        {usedEvidenceIds.length > 0 ? (
          <div className="wiki-relation-group">
            <h4>在哪用过（{usedEvidenceIds.length}）</h4>
            <div className="wiki-evidence-buttons">
              {usedEvidenceIds.map((evidenceId) => (
                <button
                  key={evidenceId}
                  type="button"
                  className="wiki-chip wiki-chip--button"
                  onClick={() => onOpenEvidence(evidenceId)}
                >
                  证据 {evidenceId}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function GraphPanel(props: WikiGraphProps) {
  const { store } = useWikiStore();
  const [graphModule, setGraphModule] = useState<GraphModule | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // 可选依赖：Agent B 的 features/graph 合并后自动优先使用其实现。
    // import.meta.glob 在未合并时不报错，合并后构建会自动打包 ../graph/index.ts。
    const graphModules = import.meta.glob('../graph/index.ts');
    const loader = graphModules['../graph/index.ts'];
    if (!loader) {
      setUnavailable(true);
      return;
    }
    loader()
      .then((module: unknown) => {
        if (cancelled) return;
        const candidate = module as GraphModule;
        if (candidate?.LocalGraph) {
          setGraphModule(candidate);
        } else {
          setUnavailable(true);
        }
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (graphModule?.LocalGraph) {
    const LocalGraph = graphModule.LocalGraph;
    const RelationList = graphModule.RelationList;
    const externalProps = { ...props, store } as WikiGraphProps;
    return (
      <div className="wiki-graph wiki-graph--external">
        <LocalGraph {...externalProps} />
        {RelationList ? <RelationList {...externalProps} /> : null}
      </div>
    );
  }

  if (unavailable) {
    return <FallbackGraph {...props} />;
  }

  return <FallbackGraph {...props} />;
}
