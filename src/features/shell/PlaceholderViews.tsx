// Phase 0 占位页面：仅用于验证 AppShell、hash 路由、面板与返回栈。
// Agent A / D 将分别用 ResearchView / WikiView 替换研究页与概念页。

import { useEffect, useState } from 'react';
import type { Block, Concept, Id, Relation, ResearchPage, Source } from '../../contracts';
import { useAppStore } from './AppStoreContext';
import { useNavigation } from './NavigationProvider';

function Loading() {
  return (
    <div className="placeholder-page">
      <p className="muted">加载中…</p>
    </div>
  );
}

function BlockSummary({ block }: { block: Block }) {
  const { openConcept, openEvidence } = useNavigation();

  switch (block.kind) {
    case 'paragraph':
    case 'note':
      return <p>{block.text}</p>;
    case 'compare':
      return (
        <div>
          <h3>{block.title}</h3>
          <div className="placeholder-note">
            <strong>{block.columns[0]}</strong> ｜ <strong>{block.columns[1]}</strong>
          </div>
          <ul className="placeholder-list">
            {block.rows.map((row) => (
              <li key={row.dimension} className="placeholder-list__item">
                <div>
                  <strong>{row.dimension}</strong>
                </div>
                <div>
                  {block.columns[0]}：{row.left}
                </div>
                <div>
                  {block.columns[1]}：{row.right}
                </div>
                <div className="citation-list">
                  {row.evidenceIds.map((evidenceId) => (
                    <button
                      key={evidenceId}
                      type="button"
                      className="citation"
                      onClick={() => openEvidence(evidenceId, 'research')}
                    >
                      引文 {evidenceId}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'experiment':
      return (
        <div>
          <h3>{block.title}</h3>
          <p className="mono">
            template={block.params.template} · logits=[{block.params.logits.join(', ')}] · T=
            {block.params.temperature}
          </p>
          <p className="muted">温度实验交互块将由 Agent C 的 TemperatureExperiment 渲染。</p>
        </div>
      );
    case 'conceptEmbed':
      return (
        <div>
          <p className="muted">概念嵌入块</p>
          <button type="button" className="btn" onClick={() => openConcept(block.conceptId)}>
            打开概念：{block.conceptId}
          </button>
        </div>
      );
    case 'exercise':
      return (
        <div>
          <p>
            <strong>{block.question}</strong>
          </p>
          <p className="muted">练习块（P1）</p>
        </div>
      );
    default:
      return null;
  }
}

export function ResearchPlaceholder({ pageId }: { pageId: Id }) {
  const { store, ready } = useAppStore();
  const { openEvidence } = useNavigation();
  const [page, setPage] = useState<ResearchPage | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void store.getPage(pageId).then((result) => {
      if (!cancelled) {
        setPage(result);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [store, ready, pageId]);

  if (!loaded) return <Loading />;

  if (!page) {
    return (
      <div className="placeholder-page">
        <h1>未找到研究页</h1>
        <p className="muted">
          页面 ID：<span className="mono">{pageId}</span>
        </p>
        <p>
          <a className="btn btn--primary" href="#/research/softmax-where-used">
            打开种子研究页
          </a>
        </p>
      </div>
    );
  }

  return (
    <article className="placeholder-page">
      <header>
        <h1>{page.title}</h1>
        <p className="muted">占位视图 · Agent A 将替换为 ResearchView</p>
      </header>
      <div className="placeholder-note">
        Phase 0 空壳：按块类型展示种子数据；引文与概念按钮已接入 NavigationProvider，用于冒烟旁证/概念面板与返回栈。
      </div>
      {page.blocks.map((block) => (
        <section
          key={block.id}
          className="block-card"
          data-block-id={block.id}
          aria-label={`区块 ${block.id}`}
        >
          <div className="block-card__meta">
            <span className="badge">{block.kind}</span>
            <span className="mono">{block.id}</span>
            {block.caption ? <span>{block.caption}</span> : null}
          </div>
          <BlockSummary block={block} />
          {block.evidenceIds.length > 0 ? (
            <div className="citation-list">
              {block.evidenceIds.map((evidenceId) => (
                <button
                  key={evidenceId}
                  type="button"
                  className="citation"
                  onClick={() => openEvidence(evidenceId, 'research')}
                >
                  引文 {evidenceId}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ))}
    </article>
  );
}

export function ConceptPlaceholder({ conceptId }: { conceptId: Id }) {
  const { store, ready } = useAppStore();
  const { goBack, openConcept, returnStackDepth } = useNavigation();
  const [concept, setConcept] = useState<Concept | undefined>(undefined);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const load = async () => {
      const [nextConcept, nextRelations] = await Promise.all([
        store.getConcept(conceptId),
        store.getRelations(),
      ]);
      if (!cancelled) {
        setConcept(nextConcept);
        setRelations(nextRelations);
        setLoaded(true);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [store, ready, conceptId]);

  if (!loaded) return <Loading />;

  if (!concept) {
    return (
      <div className="placeholder-page">
        <h1>未找到概念</h1>
        <p className="muted">
          概念 ID：<span className="mono">{conceptId}</span>
        </p>
        <p>
          <a className="btn" href="#/concept/softmax">
            打开 Softmax
          </a>
        </p>
      </div>
    );
  }

  const related = relations.filter((relation) => relation.from === concept.id || relation.to === concept.id);

  return (
    <article className="placeholder-page">
      <header>
        <h1>{concept.name}</h1>
        <p className="muted">占位视图 · Agent D 将替换为 WikiView</p>
        {concept.aliases.length > 0 ? (
          <p className="muted">别名：{concept.aliases.join('、')}</p>
        ) : null}
      </header>
      <div className="placeholder-note">
        Wiki 修订 {concept.wiki.revision} · 更新者 {concept.wiki.updatedBy} ·{' '}
        <span className="mono">{concept.wiki.updatedAt}</span>
      </div>
      <section className="block-card">
        <h2>摘要</h2>
        <p>{concept.wiki.summary}</p>
        {concept.wiki.sections.map((section) => (
          <div key={section.heading}>
            <h3>{section.heading}</h3>
            <p>{section.body}</p>
          </div>
        ))}
      </section>
      <section className="block-card">
        <h2>一跳关系（{related.length}）</h2>
        <ul className="placeholder-list">
          {related.map((relation) => {
            const otherId = relation.from === concept.id ? relation.to : relation.from;
            const direction =
              relation.from === concept.id ? '→' : '←';
            return (
              <li key={relation.id} className="placeholder-list__item">
                <span className="badge">{relation.kind}</span> {direction}{' '}
                <button type="button" className="btn" onClick={() => openConcept(otherId)}>
                  {otherId}
                </button>
                <div className="muted">
                  evidenceIds：{relation.evidenceIds.join('、') || '无'}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {returnStackDepth > 0 ? (
        <p>
          <button type="button" className="btn" onClick={goBack}>
            返回上一处
          </button>
        </p>
      ) : null}
    </article>
  );
}

export function SourcesPlaceholder() {
  const { store, ready } = useAppStore();
  const [sources, setSources] = useState<Source[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void store.getSources().then((result) => {
      if (!cancelled) {
        setSources(result);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [store, ready]);

  if (!loaded) return <Loading />;

  return (
    <div className="placeholder-page">
      <header>
        <h1>资料</h1>
        <p className="muted">占位视图 · 导入与别名匹配由 Agent D 实现</p>
      </header>
      <div className="placeholder-note">
        Phase 0 仅展示种子来源的短摘录与出处；演示导入摘录见 docs/demo/import-snippet.md。
      </div>
      <ul className="placeholder-list">
        {sources.map((source) => (
          <li key={source.id} className="placeholder-list__item">
            <div className="block-card__meta">
              <span className="badge">{source.course}</span>
              <span className="mono">{source.id}</span>
              {source.version ? <span>{source.version}</span> : null}
            </div>
            <h2>{source.title}</h2>
            {source.url ? (
              <p>
                <a href={source.url} target="_blank" rel="noreferrer">
                  官方出处
                </a>
              </p>
            ) : null}
            <ul>
              {source.segments.map((segment) => (
                <li key={segment.id}>
                  <strong>{segment.label}</strong>
                  <p className="muted">{segment.text}</p>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NotFoundPlaceholder({ hash }: { hash: string }) {
  return (
    <div className="placeholder-page">
      <h1>页面未找到</h1>
      <p className="muted">
        无法识别的地址：<span className="mono">{hash || '（空）'}</span>
      </p>
      <p>
        <a className="btn btn--primary" href="#/research/softmax-where-used">
          打开种子研究页
        </a>
      </p>
    </div>
  );
}
