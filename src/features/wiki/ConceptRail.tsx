// 概念页右侧资源栏：本页目录、相关概念、本地文件、网络链接、GitHub 引用与视频。
import type { Concept, ConceptResource, Evidence, Id, Relation, RelationKind } from '../../contracts';

export interface ConceptRailProps {
  concept: Concept;
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  onOpenConcept: (conceptId: Id) => void;
  onOpenEvidence: (evidenceId: Id) => void;
  onOpenSources: () => void;
}

const KIND_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

function scrollToId(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function ResourceLink({
  resource,
  onOpenEvidence,
}: {
  resource: ConceptResource;
  onOpenEvidence: (evidenceId: Id) => void;
}) {
  const body = (
    <>
      <span className="wiki-rail__res-title">{resource.title}</span>
      {resource.meta ? <span className="wiki-rail__res-meta">{resource.meta}</span> : null}
      {resource.description ? (
        <span className="wiki-rail__res-desc">{resource.description}</span>
      ) : null}
    </>
  );

  if (resource.evidenceId) {
    return (
      <li>
        <button
          type="button"
          className="wiki-rail__res wiki-rail__res--button"
          onClick={() => onOpenEvidence(resource.evidenceId as Id)}
        >
          {body}
        </button>
      </li>
    );
  }
  if (resource.href?.startsWith('#')) {
    return (
      <li>
        <a className="wiki-rail__res" href={resource.href}>
          {body}
        </a>
      </li>
    );
  }
  if (resource.href) {
    return (
      <li>
        <a className="wiki-rail__res" href={resource.href} target="_blank" rel="noreferrer">
          {body}
        </a>
      </li>
    );
  }
  return (
    <li>
      <span className="wiki-rail__res">{body}</span>
    </li>
  );
}

export function ConceptRail({
  concept,
  concepts,
  relations,
  evidences,
  onOpenConcept,
  onOpenEvidence,
  onOpenSources,
}: ConceptRailProps) {
  const resources = concept.wiki.resources ?? [];
  const localResources = resources.filter((resource) => resource.kind === 'local');
  const webResources = resources.filter(
    (resource) => resource.kind === 'web' || resource.kind === 'paper'
  );
  const githubResources = resources.filter((resource) => resource.kind === 'github');
  const youtubeResources = resources.filter((resource) => resource.kind === 'youtube');

  const conceptById = new Map(concepts.map((item) => [item.id, item]));
  const neighborMap = new Map<Id, { concept: Concept; labels: string[] }>();
  for (const relation of relations) {
    if (relation.from !== concept.id && relation.to !== concept.id) continue;
    const otherId = relation.from === concept.id ? relation.to : relation.from;
    const other = conceptById.get(otherId);
    if (!other) continue;
    const entry = neighborMap.get(otherId) ?? { concept: other, labels: [] };
    const label = KIND_LABEL[relation.kind];
    if (!entry.labels.includes(label)) entry.labels.push(label);
    neighborMap.set(otherId, entry);
  }
  const neighbors = Array.from(neighborMap.values()).sort((a, b) =>
    a.concept.name.localeCompare(b.concept.name, 'zh-CN')
  );

  const tocItems = [
    { id: 'wiki-doc-summary', label: '摘要' },
    ...concept.wiki.sections.map((section, index) => ({
      id: `wiki-doc-${index}`,
      label: section.heading,
    })),
    { id: 'wiki-doc-evidence', label: '来源证据' },
    { id: 'wiki-doc-used', label: '使用位置' },
  ];

  return (
    <aside className="wiki-rail" aria-label="词条资源与目录">
      <section className="wiki-rail__section">
        <p className="wiki-rail__heading">本页目录</p>
        <nav className="wiki-rail__toc" aria-label="本页目录">
          {tocItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="wiki-rail__toc-item"
              onClick={() => scrollToId(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </section>

      <section className="wiki-rail__section">
        <p className="wiki-rail__heading">解释这个概念的资料</p>
        {localResources.length === 0 ? (
          <p className="wiki-muted wiki-small">还没有关联的本地文件；导入资料后会自动出现在这里。</p>
        ) : (
          <ul className="wiki-rail__list">
            {localResources.map((resource) => (
              <ResourceLink
                key={resource.id}
                resource={resource}
                onOpenEvidence={onOpenEvidence}
              />
            ))}
          </ul>
        )}
        <button type="button" className="wiki-rail__more" onClick={onOpenSources}>
          查看全部资料 →
        </button>
      </section>

      {githubResources.length > 0 ? (
        <section className="wiki-rail__section">
          <p className="wiki-rail__heading">GitHub 引用</p>
          <ul className="wiki-rail__list">
            {githubResources.map((resource) => (
              <ResourceLink
                key={resource.id}
                resource={resource}
                onOpenEvidence={onOpenEvidence}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {webResources.length > 0 ? (
        <section className="wiki-rail__section">
          <p className="wiki-rail__heading">网络链接</p>
          <ul className="wiki-rail__list">
            {webResources.map((resource) => (
              <ResourceLink
                key={resource.id}
                resource={resource}
                onOpenEvidence={onOpenEvidence}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {youtubeResources.length > 0 ? (
        <section className="wiki-rail__section">
          <p className="wiki-rail__heading">视频</p>
          <ul className="wiki-rail__list">
            {youtubeResources.map((resource) => (
              <ResourceLink
                key={resource.id}
                resource={resource}
                onOpenEvidence={onOpenEvidence}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="wiki-rail__section">
        <p className="wiki-rail__heading">相关概念（{neighbors.length}）</p>
        {neighbors.length === 0 ? (
          <p className="wiki-muted wiki-small">暂无关联词条。</p>
        ) : (
          <div className="wiki-rail__chips">
            {neighbors.map(({ concept: neighbor, labels }) => (
              <button
                key={neighbor.id}
                type="button"
                className="wiki-rail__chip"
                onClick={() => onOpenConcept(neighbor.id)}
                title={`${neighbor.name} · ${labels.join(' / ')}`}
              >
                {neighbor.icon ? (
                  <span className="wiki-rail__chip-icon">{neighbor.icon}</span>
                ) : null}
                <span>{neighbor.name}</span>
                <span className="wiki-rail__chip-kind">{labels.join('/')}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <p className="wiki-rail__footnote">
        词条修订 v{concept.wiki.revision} · 关联证据 {evidences.length} 条
      </p>
    </aside>
  );
}
