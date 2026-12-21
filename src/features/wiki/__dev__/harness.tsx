// 仅用于 Agent D 本地验收与截图：把 WikiView / SourcesView 接到 AppShell 与 NavigationProvider。
// 不属于生产入口；Agent 0 在 App.tsx 中装配真实路由后即可删除。

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '../../shell/AppShell';
import { AppStoreProvider } from '../../shell/AppStoreContext';
import { NavigationProvider, useNavigation } from '../../shell/NavigationProvider';
import {
  NotFoundPlaceholder,
  ResearchPlaceholder,
} from '../../shell/PlaceholderViews';
import { SourcesView, WikiView } from '..';
import '../../../styles/tokens.css';
import '../../../styles/global.css';

function HarnessOutlet() {
  const { route } = useNavigation();
  switch (route.name) {
    case 'concept':
      return <WikiView conceptId={route.conceptId} />;
    case 'sources':
      return <SourcesView />;
    case 'research':
      return <ResearchPlaceholder pageId={route.pageId} />;
    case 'graph':
      return <WikiView conceptId="attention" />;
    case 'ask':
      return null;
    default:
      return <NotFoundPlaceholder hash={route.hash} />;
  }
}

if (!window.location.hash) {
  window.location.hash = '#/concept/temperature-sampling';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppStoreProvider>
      <NavigationProvider>
        <AppShell>
          <HarnessOutlet />
        </AppShell>
      </NavigationProvider>
    </AppStoreProvider>
  </StrictMode>
);
