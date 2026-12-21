import { useEffect, useMemo, useState } from 'react';
import {
  STORE_CHANGED_EVENT,
  type Concept,
  type ResearchPage,
} from '../../contracts';
import { useStore, useStoreReady } from '../../platform/store/StoreProvider';
import { useNavigation } from './NavigationProvider';

export function LeftNav() {
  const store = useStore();
  const ready = useStoreReady();
  const { route } = useNavigation();
  const [pages, setPages] = useState<ResearchPage[]>([]);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const load = async () => {
      const [nextPages, nextConcepts] = await Promise.all([store.getPages(), store.getConcepts()]);
      if (!cancelled) {
        setPages(nextPages);
        setConcepts(nextConcepts);
      }
    };
    void load();
    const onChange = () => {
      void load();
    };
    window.addEventListener(STORE_CHANGED_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(STORE_CHANGED_EVENT, onChange);
    };
  }, [store, ready]);

  const filteredConcepts = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return concepts;
    return concepts.filter((concept) =>
      [concept.name, ...concept.aliases, concept.wiki.summary]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [concepts, filter]);

  return (
    <nav className="left-nav" aria-label="主导航">
      <div className="left-nav__section">
        <p className="left-nav__heading">探索</p>
        <ul className="left-nav__list">
          <li>
            <a
              className={`left-nav__link left-nav__link--graph${
                route.name === 'graph' ? ' left-nav__link--active' : ''
              }`}
              href="#/graph"
              aria-current={route.name === 'graph' ? 'page' : undefined}
            >
              <span className="left-nav__glyph" aria-hidden="true">
                ◎
              </span>
              知识图谱
            </a>
          </li>
        </ul>
      </div>

      <div className="left-nav__section">
        <p className="left-nav__heading">研究页</p>
        <ul className="left-nav__list">
          {pages.map((page) => {
            const active = route.name === 'research' && route.pageId === page.id;
            return (
              <li key={page.id}>
                <a
                  className={`left-nav__link${active ? ' left-nav__link--active' : ''}`}
                  href={`#/research/${encodeURIComponent(page.id)}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {page.title}
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="left-nav__section">
        <p className="left-nav__heading">概念 · {concepts.length}</p>
        <label className="left-nav__search">
          <span className="sr-only">筛选概念</span>
          <input
            type="search"
            placeholder="筛选概念…"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
        <ul className="left-nav__list left-nav__list--concepts">
          {filteredConcepts.map((concept) => {
            const active = route.name === 'concept' && route.conceptId === concept.id;
            return (
              <li key={concept.id}>
                <a
                  className={`left-nav__link${active ? ' left-nav__link--active' : ''}`}
                  href={`#/concept/${encodeURIComponent(concept.id)}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {concept.icon ? (
                    <span className={`left-nav__concept-icon left-nav__concept-icon--${concept.group ?? 'foundation'}`}>
                      {concept.icon}
                    </span>
                  ) : null}
                  <span className="left-nav__link-text">{concept.name}</span>
                </a>
              </li>
            );
          })}
          {filteredConcepts.length === 0 ? (
            <li className="left-nav__empty">没有匹配的概念</li>
          ) : null}
        </ul>
      </div>

      <div className="left-nav__section">
        <p className="left-nav__heading">资料</p>
        <ul className="left-nav__list">
          <li>
            <a
              className={`left-nav__link${route.name === 'sources' ? ' left-nav__link--active' : ''}`}
              href="#/sources"
              aria-current={route.name === 'sources' ? 'page' : undefined}
            >
              全部资料
            </a>
          </li>
        </ul>
      </div>

      <p className="left-nav__note">Phase 2 · 知识图谱 / 概念词条 / 研究页 / 资料</p>
    </nav>
  );
}
