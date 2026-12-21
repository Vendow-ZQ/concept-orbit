// 关系列表：与局部图共用同一份 nodes/edges 数据，按前置/应用/相关/在哪用过分组。

import type { Id, RelationKind, Store } from '../../contracts';
import { RELATION_COLORS, RELATION_KIND_LABEL } from './colors';
import { describeRelation, resolveEvidences } from './relationText';
import { useNeighborhood } from './useNeighborhood';
import type { GraphEdge, RelationFilter } from './types';
import './graph.css';

const KIND_ORDER: RelationKind[] = ['prereq', 'applies', 'related'];

export interface RelationListProps {
  conceptId: Id;
  onOpenConcept: (conceptId: Id) => void;
  onOpenEvidence: (evidenceId: Id, from?: 'research' | 'graph' | 'wiki') => void;
  store?: Store;
  /** 可选覆盖筛选；默认与同概念的局部图共享筛选状态 */
  filter?: RelationFilter;
  className?: string;
}

export function RelationList({
  conceptId,
  onOpenConcept,
  onOpenEvidence,
  store,
  filter: filterProp,
  className,
}: RelationListProps) {
  const neighborhood = useNeighborhood(conceptId, store);
  const activeFilter = filterProp ?? neighborhood.filter;

  if (neighborhood.status === 'loading') {
    return (
      <div className={`graph-list ${className ?? ''}`.trim()}>
        <div className="graph-state">关系列表加载中…</div>
      </div>
    );
  }

  if (neighborhood.status === 'error') {
    return (
      <div className={`graph-list ${className ?? ''}`.trim()}>
        <div className="graph-state graph-state--error">
          关系列表加载失败：{neighborhood.error ?? '未知错误'}
        </div>
      </div>
    );
  }

  if (neighborhood.status === 'missing' || !neighborhood.center) {
    return (
      <div className={`graph-list ${className ?? ''}`.trim()}>
        <div className="graph-state">
          未找到概念 <span className="mono">{conceptId}</span>，暂无关系列表。
        </div>
      </div>
    );
  }

  const names = neighborhood.conceptNames;

  const renderEndpoint = (id: Id, name: string) => {
    if (id === conceptId) {
      return <span className="graph-list__center">{name}</span>;
    }
    return (
      <button type="button" className="graph-concept-btn" onClick={() => onOpenConcept(id)}>
        {name}
      </button>
    );
  };

  const renderEdgeItem = (edge: GraphEdge) => {
    const fromName = names[edge.from] ?? edge.from;
    const toName = names[edge.to] ?? edge.to;
    const color = RELATION_COLORS[edge.kind];
    const arrow = edge.kind === 'related' ? '↔' : '→';
    const resolved = resolveEvidences(
      edge.evidenceIds,
      neighborhood.evidences,
      neighborhood.sources
    );

    return (
      <li key={edge.id} className="graph-list__item" data-relation-id={edge.id}>
        <div className="graph-list__row">
          <span className="graph-kind-badge" style={{ color, borderColor: color }}>
            {RELATION_KIND_LABEL[edge.kind]}
          </span>
          <span className="graph-list__relation">
            {renderEndpoint(edge.from, fromName)}
            <span className="graph-list__arrow" style={{ color }}>
              {arrow}
            </span>
            {renderEndpoint(edge.to, toName)}
          </span>
        </div>
        <p className="graph-list__desc">
          {edge.manualReason
            ? `记录者理由：${edge.manualReason}`
            : describeRelation(edge.kind, fromName, toName)}
        </p>
        <div className="graph-list__citations">
          {resolved.length === 0 ? (
            <span className="graph-list__empty">暂无来源证据</span>
          ) : (
            resolved.map((item) =>
              item.missing ? (
                <span key={item.id} className="graph-evidence__missing">
                  来源缺失，请补充（{item.id}）
                </span>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  className="graph-citation"
                  onClick={() => onOpenEvidence(item.id, 'graph')}
                >
                  <span className="graph-citation__course">{item.course || '来源'}</span>
                  <span>
                    {item.sourceTitle} · {item.segmentLabel}
                  </span>
                </button>
              )
            )
          )}
        </div>
      </li>
    );
  };

  return (
    <div className={`graph-list ${className ?? ''}`.trim()} data-list-concept={conceptId}>
      {KIND_ORDER.map((kind) => {
        if (activeFilter !== 'all' && activeFilter !== kind) return null;
        const edges = neighborhood.visibleEdges.filter((edge) => edge.kind === kind);
        return (
          <section
            key={kind}
            className="graph-list__group"
            data-group={kind}
            aria-label={`${RELATION_KIND_LABEL[kind]}关系`}
          >
            <h4 className="graph-list__title">
              <span
                className="graph-legend__dot"
                style={{ backgroundColor: RELATION_COLORS[kind] }}
              />
              {RELATION_KIND_LABEL[kind]}
              <span className="graph-list__count">{edges.length}</span>
            </h4>
            {edges.length === 0 ? (
              <p className="graph-list__empty">暂无{RELATION_KIND_LABEL[kind]}关系</p>
            ) : (
              <ul className="graph-list__items">{edges.map(renderEdgeItem)}</ul>
            )}
          </section>
        );
      })}

      <section className="graph-list__group" data-group="usages" aria-label="在哪用过">
        <h4 className="graph-list__title">
          在哪用过
          <span className="graph-list__count">{neighborhood.usages.length}</span>
        </h4>
        {neighborhood.usages.length === 0 ? (
          <p className="graph-list__empty">暂无引用记录</p>
        ) : (
          <ul className="graph-list__items">
            {neighborhood.usages.map((item) => (
              <li
                key={item.evidenceId}
                className="graph-list__item graph-list__item--usage"
                data-evidence-id={item.evidenceId}
              >
                {item.missing ? (
                  <span className="graph-evidence__missing">
                    来源缺失，请补充（{item.evidenceId}）
                  </span>
                ) : (
                  <button
                    type="button"
                    className="graph-usage-btn"
                    onClick={() => onOpenEvidence(item.evidenceId, 'graph')}
                  >
                    <span className="graph-usage-btn__meta">
                      <span className="graph-citation__course">{item.course || '来源'}</span>
                      <span>
                        {item.sourceTitle} · {item.segmentLabel}
                      </span>
                    </span>
                    {item.quote ? (
                      <span className="graph-usage-btn__quote">“{item.quote}”</span>
                    ) : null}
                    {item.pageTitles.length > 0 ? (
                      <span className="graph-usage-btn__pages">
                        研究页：{item.pageTitles.join('、')}
                      </span>
                    ) : null}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
