import { AskView } from './features/ask/AskView';
import { ResearchView } from './features/research';
import { AppShell } from './features/shell/AppShell';
import { NavigationProvider, useNavigation } from './features/shell/NavigationProvider';
import { NotFoundPlaceholder } from './features/shell/PlaceholderViews';
import { KnowledgeGraphView, SourcesView, WikiView } from './features/wiki';
import { StoreProvider } from './platform/store/StoreProvider';
import { seedBundle } from './seed';

function RouteOutlet() {
  const { route } = useNavigation();
  switch (route.name) {
    case 'research':
      return <ResearchView pageId={route.pageId} />;
    case 'concept':
      return <WikiView conceptId={route.conceptId} />;
    case 'graph':
      return <KnowledgeGraphView />;
    case 'ask':
      return <AskView />;
    case 'sources':
      return <SourcesView />;
    default:
      return <NotFoundPlaceholder hash={route.hash} />;
  }
}

export default function App() {
  return (
    <StoreProvider seed={seedBundle}>
      <NavigationProvider>
        <AppShell>
          <RouteOutlet />
        </AppShell>
      </NavigationProvider>
    </StoreProvider>
  );
}
