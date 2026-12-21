import type { ReactNode } from 'react';
import { usePanel } from '../../contracts';
import { LeftNav } from './LeftNav';
import { PanelHost } from './PanelHost';
import { TopBar } from './TopBar';

export function AppShell({ children }: { children: ReactNode }) {
  const { panel } = usePanel();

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
