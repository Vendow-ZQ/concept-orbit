// 左侧概念树：按分组折叠/展开，供知识图谱与知识卡片图板共用。
import { useMemo, useState } from 'react';
import type { Concept, ConceptGroup, Id } from '../../contracts';

const GROUP_ORDER: ConceptGroup[] = [
  'foundation',
  'attention',
  'architecture',
  'generation',
  'training',
];

const GROUP_LABEL: Record<ConceptGroup, string> = {
  foundation: '基础概念',
  attention: '注意力机制',
  architecture: 'Transformer 架构',
  generation: '生成与解码',
  training: '训练目标',
};

export interface ConceptTreeProps {
  concepts: Concept[];
  activeId?: Id;
  onOpenConcept: (conceptId: Id) => void;
  onCollapse: () => void;
}

export function ConceptTree({ concepts, activeId, onOpenConcept, onCollapse }: ConceptTreeProps) {
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<Set<ConceptGroup>>(() => new Set());

  const query = filter.trim().toLowerCase();

  const grouped = useMemo(() => {
    const map = new Map<ConceptGroup, Concept[]>();
    for (const group of GROUP_ORDER) map.set(group, []);
    for (const concept of concepts) {
      const haystack = [concept.name, ...concept.aliases].join(' ').toLowerCase();
      if (query && !haystack.includes(query)) continue;
      map.get(concept.group ?? 'foundation')?.push(concept);
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    return map;
  }, [concepts, query]);

  const toggleGroup = (group: ConceptGroup): void => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  return (
    <div className="concept-tree">
      <div className="side-panel__head">
        <span className="side-panel__title">概念</span>
        <button type="button" className="side-panel__icon" onClick={onCollapse} aria-label="收起概念栏">
          ‹
        </button>
      </div>

      <input
        className="side-search"
        type="search"
        placeholder="搜索…"
        aria-label="搜索概念"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />

      <div className="concept-tree__groups">
        {GROUP_ORDER.map((group) => {
          const items = grouped.get(group) ?? [];
          if (items.length === 0) return null;
          const open = query.length > 0 || !collapsed.has(group);
          return (
            <section key={group} className="tree-group">
              <button
                type="button"
                className="tree-group__head"
                aria-expanded={open}
                onClick={() => toggleGroup(group)}
              >
                <span className={`tree-chevron${open ? ' tree-chevron--open' : ''}`} aria-hidden="true">
                  ›
                </span>
                <span className="tree-group__label">{GROUP_LABEL[group]}</span>
                <span className="tree-group__count">{items.length}</span>
              </button>
              {open ? (
                <ul className="tree-list">
                  {items.map((concept) => (
                    <li key={concept.id}>
                      <button
                        type="button"
                        className={`tree-item${concept.id === activeId ? ' tree-item--active' : ''}`}
                        onClick={() => onOpenConcept(concept.id)}
                      >
                        <span
                          className={`tree-dot tree-dot--${concept.group ?? 'foundation'}`}
                          aria-hidden="true"
                        />
                        <span className="tree-item__name">{concept.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
        {query && GROUP_ORDER.every((group) => (grouped.get(group) ?? []).length === 0) ? (
          <p className="side-empty">无匹配概念</p>
        ) : null}
      </div>
    </div>
  );
}
