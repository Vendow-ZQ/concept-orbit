import { useEffect, useState } from 'react';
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

  return (
    <nav className="left-nav" aria-label="主导航">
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
        <p className="left-nav__heading">概念</p>
        <ul className="left-nav__list">
          {concepts.map((concept) => {
            const active = route.name === 'concept' && route.conceptId === concept.id;
            return (
              <li key={concept.id}>
                <a
                  className={`left-nav__link${active ? ' left-nav__link--active' : ''}`}
                  href={`#/concept/${encodeURIComponent(concept.id)}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {concept.name}
                </a>
              </li>
            );
          })}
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

      <p className="left-nav__note">Phase 1 集成版 · 研究页 / 概念 Wiki / 资料</p>
    </nav>
  );
}
