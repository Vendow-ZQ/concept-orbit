// 右栏「引用与索引」：概念图板与知识问答共用，展示文件、链接、引用证据与相关概念 / 研究页索引。
import { useMemo } from 'react';
import type {
  ChangeSet,
  Concept,
  ConceptResource,
  Evidence,
  Id,
  Relation,
  RelationKind,
  ResearchPage,
  Source,
} from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { findMentions } from './aliasMatch';

const RELATION_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

function ResourceRow({
  resource,
  onOpenEvidence,
}: {
  resource: ConceptResource;
  onOpenEvidence: (evidenceId: Id) => void;
}) {
  const body = (
    <>
      <span className="rail-row__title">{resource.title}</span>
      {resource.meta ? <span className="rail-row__meta">{resource.meta}</span> : null}
    </>
  );
  if (resource.evidenceId) {
    return (
      <li>
        <button
          type="button"
          className="rail-row"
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
        <a className="rail-row" href={resource.href}>
          {body}
        </a>
      </li>
    );
  }
  if (resource.href) {
    return (
      <li>
        <a className="rail-row" href={resource.href} target="_blank" rel="noreferrer">
          {body}
        </a>
      </li>
    );
  }
  return (
    <li>
      <span className="rail-row">{body}</span>
    </li>
  );
}

export interface ConceptReferencePanelProps {
  concept?: Concept | null;
  concepts: Concept[];
  relations: Relation[];
  evidences: Evidence[];
  sources: Source[];
  changeSets: ChangeSet[];
  pages: ResearchPage[];
  onCollapse: () => void;
}

export function ConceptReferencePanel({
  concept,
  concepts,
  relations,
  evidences,
  sources,
  changeSets,
  pages,
  onCollapse,
}: ConceptReferencePanelProps) {
  const { openConcept, openResearch, openEvidence, openSources } = useNavigation();

  const evidenceById = useMemo(() => {
    const map = new Map<Id, Evidence>();
    for (const evidence of evidences) map.set(evidence.id, evidence);
    for (const changeSet of changeSets) {
      for (const evidence of changeSet.newEvidence) {
        if (!map.has(evidence.id)) map.set(evidence.id, evidence);
      }
    }
    return map;
  }, [evidences, changeSets]);

  const sourceSegment = useMemo(() => {
    const map = new Map<Id, { source: Source; label: string }>();
    for (const source of sources) {
      for (const segment of source.segments) {
        map.set(segment.id, { source, label: segment.label });
      }
    }
    return map;
  }, [sources]);

  const conceptEvidence = useMemo(() => {
    if (!concept) return [] as Evidence[];
    const ids: Id[] = [];
    const add = (id: Id): void => {
      if (!ids.includes(id)) ids.push(id);
    };
    for (const relation of relations) {
      if (relation.from !== concept.id && relation.to !== concept.id) continue;
      for (const evidenceId of relation.evidenceIds) add(evidenceId);
    }
    for (const changeSet of changeSets) {
      if (changeSet.conceptId !== concept.id || changeSet.status !== 'confirmed') continue;
      for (const evidence of changeSet.newEvidence) add(evidence.id);
    }
    return ids
      .map((id) => evidenceById.get(id))
      .filter((evidence): evidence is Evidence => Boolean(evidence));
  }, [concept, relations, changeSets, evidenceById]);

  const usedInPages = useMemo(() => {
    if (!concept) return [] as ResearchPage[];
    const terms = [concept.name, ...concept.aliases]
      .map((term) => term.normalize('NFKC').toLowerCase().replace(/\s+/gu, ''))
      .filter(Boolean);
    return pages.filter((page) =>
      page.blocks.some((block) => {
        if (block.kind === 'conceptEmbed') return block.conceptId === concept.id;
        const text =
          block.kind === 'paragraph' || block.kind === 'note'
            ? block.text
            : block.kind === 'exercise'
              ? `${block.question} ${block.explanation}`
              : block.kind === 'compare'
                ? `${block.title} ${block.rows.map((row) => `${row.left} ${row.right}`).join(' ')}`
                : block.kind === 'experiment'
                  ? `${block.title} ${block.observation ?? ''}`
                  : '';
        const normalized = text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
        return terms.some((term) => normalized.includes(term));
      })
    );
  }, [concept, pages]);

  const usedInMentions = useMemo(() => {
    if (!concept) return 0;
    let total = 0;
    for (const source of sources) {
      for (const segment of source.segments) {
        total += findMentions(segment.text, [concept]).length;
      }
    }
    return total;
  }, [concept, sources]);

  const neighbors = useMemo(() => {
    if (!concept) return [] as Array<{ concept: Concept; label: string }>;
    const conceptById = new Map(concepts.map((item) => [item.id, item]));
    const map = new Map<Id, { concept: Concept; labels: string[] }>();
    for (const relation of relations) {
      if (relation.from !== concept.id && relation.to !== concept.id) continue;
      const otherId = relation.from === concept.id ? relation.to : relation.from;
      const other = conceptById.get(otherId);
      if (!other) continue;
      const entry = map.get(otherId) ?? { concept: other, labels: [] };
      const label = RELATION_LABEL[relation.kind];
      if (!entry.labels.includes(label)) entry.labels.push(label);
      map.set(otherId, entry);
    }
    return Array.from(map.values())
      .map((entry) => ({ concept: entry.concept, label: entry.labels.join('/') }))
      .sort((a, b) => a.concept.name.localeCompare(b.concept.name, 'zh-CN'));
  }, [concept, concepts, relations]);

  const resources = concept?.wiki.resources ?? [];
  const localResources = resources.filter((resource) => resource.kind === 'local');
  const linkResources = resources.filter((resource) => resource.kind !== 'local');

  return (
    <div className="concept-tree">
      <div className="side-panel__head">
        <span className="side-panel__title">引用与索引</span>
        <button
          type="button"
          className="side-panel__icon"
          onClick={onCollapse}
          aria-label="收起引用栏"
        >
          ›
        </button>
      </div>

      <div className="rail-scroll">
        <section className="rail-section">
          <h3>文件</h3>
          {localResources.length === 0 ? (
            <p className="side-empty">暂无</p>
          ) : (
            <ul className="rail-list">
              {localResources.map((resource) => (
                <ResourceRow
                  key={resource.id}
                  resource={resource}
                  onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="rail-section">
          <h3>链接</h3>
          {linkResources.length === 0 ? (
            <p className="side-empty">暂无</p>
          ) : (
            <ul className="rail-list">
              {linkResources.map((resource) => (
                <ResourceRow
                  key={resource.id}
                  resource={resource}
                  onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'wiki')}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="rail-section">
          <h3>引用 {conceptEvidence.length}</h3>
          {conceptEvidence.length === 0 ? (
            <p className="side-empty">暂无</p>
          ) : (
            <ul className="rail-list">
              {conceptEvidence.map((evidence) => {
                const info = sourceSegment.get(evidence.segmentId);
                return (
                  <li key={evidence.id}>
                    <button
                      type="button"
                      className="rail-quote"
                      onClick={() => openEvidence(evidence.id, 'wiki')}
                    >
                      <span className="rail-quote__text">{evidence.quote}</span>
                      <span className="rail-row__meta">
                        {info ? `${info.source.title} · ${info.label}` : evidence.segmentId}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rail-section">
          <h3>索引</h3>
          {neighbors.length > 0 ? (
            <div className="rail-chips">
              {neighbors.map(({ concept: neighbor, label }) => (
                <button
                  key={neighbor.id}
                  type="button"
                  className="rail-chip"
                  title={label}
                  onClick={() => openConcept(neighbor.id)}
                >
                  {neighbor.name}
                </button>
              ))}
            </div>
          ) : null}
          {usedInPages.length > 0 ? (
            <ul className="rail-list">
              {usedInPages.map((page) => (
                <li key={page.id}>
                  <button type="button" className="rail-row" onClick={() => openResearch(page.id)}>
                    <span className="rail-row__title">{page.title}</span>
                    <span className="rail-row__meta">研究页</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {usedInMentions > 0 ? (
            <button type="button" className="rail-more" onClick={() => openSources()}>
              资料提及 {usedInMentions} 处
            </button>
          ) : null}
          {neighbors.length === 0 && usedInPages.length === 0 && usedInMentions === 0 ? (
            <p className="side-empty">暂无</p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
