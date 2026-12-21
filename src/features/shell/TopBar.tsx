import { useNavigation } from './NavigationProvider';
import type { Route } from '../../contracts';

function routeLabel(route: Route): string {
  switch (route.name) {
    case 'research':
      return `研究页 · ${route.pageId}`;
    case 'concept':
      return `概念 · ${route.conceptId}`;
    case 'graph':
      return '知识图谱';
    case 'sources':
      return '资料';
    default:
      return '页面未找到';
  }
}

export function TopBar() {
  const { route, returnStackDepth, goBack } = useNavigation();

  return (
    <header className="top-bar">
      <a className="top-bar__brand" href="#/research/softmax-where-used">
        <span className="top-bar__mark" aria-hidden="true">
          知
        </span>
        知引
      </a>
      <div className="top-bar__title" aria-live="polite">
        {routeLabel(route)}
      </div>
      <div className="top-bar__actions">
        <span className="badge">本地示例</span>
        {returnStackDepth > 0 ? (
          <button type="button" className="btn" onClick={goBack}>
            返回
          </button>
        ) : null}
        <a className="btn btn--ghost" href="#/sources">
          资料
        </a>
      </div>
    </header>
  );
}
