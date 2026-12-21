import type { ReactNode } from 'react';
import { usePanel } from '../../contracts';
import { LeftNav } from './LeftNav';
import { useNavigation } from './NavigationProvider';
import { PanelHost } from './PanelHost';
import { TopBar } from './TopBar';

export function AppShell({ children }: { children: ReactNode }) {
  const { panel } = usePanel();
  const { route } = useNavigation();
  const immersive = route.name === 'graph' || route.name === 'concept' || route.name === 'ask';

  if (immersive) {
    return (
      <div className="app-immersive">
        {children}
        <PanelHost />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <TopBar />
      <div className={`app-body${panel ? ' app-body--with-panel' : ''}`}>
        <LeftNav />
        <main className="app-main" id="main-content">
          <div className="route-outlet">{children}</div>
        </main>
        <PanelHost />
      </div>
    </div>
  );
}
