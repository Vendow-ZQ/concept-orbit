import { AppShell } from './features/shell/AppShell';
import { AppStoreProvider } from './features/shell/AppStoreContext';
import { NavigationProvider, useNavigation } from './features/shell/NavigationProvider';
import {
  ConceptPlaceholder,
  NotFoundPlaceholder,
  ResearchPlaceholder,
  SourcesPlaceholder,
} from './features/shell/PlaceholderViews';

function RouteOutlet() {
  const { route } = useNavigation();
  switch (route.name) {
    case 'research':
      return <ResearchPlaceholder pageId={route.pageId} />;
    case 'concept':
      return <ConceptPlaceholder conceptId={route.conceptId} />;
    case 'sources':
      return <SourcesPlaceholder />;
    default:
      return <NotFoundPlaceholder hash={route.hash} />;
  }
}

export default function App() {
  return (
    <AppStoreProvider>
      <NavigationProvider>
        <AppShell>
          <RouteOutlet />
        </AppShell>
      </NavigationProvider>
    </AppStoreProvider>
  );
}
