import { useEffect } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { SongPage } from './pages/SongPage';
import { EditSongPage } from './pages/EditSongPage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { CreditsPage } from './pages/CreditsPage';
import { RequestPage } from './pages/RequestPage';
import { SetsPage } from './pages/SetsPage';
import { SetPage } from './pages/SetPage';
import { GuidePage } from './pages/GuidePage';
import { ImportPage } from './pages/ImportPage';
import { TermsPage } from './pages/TermsPage';
import { HelpPage } from './pages/HelpPage';
import { InstallPage } from './pages/InstallPage';

// Heavier, less-frequent screens load on demand (still precached for offline by the service worker).
const lazy = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => async () => ({ Component: (await load())[name] });
import { useLibrary } from './lib/library';
import { useUserData } from './lib/userdata';
import { resolvedTheme, useSettings } from './lib/settings';

/** Redirect an old path prefix to its new name, keeping the rest of the path and the query. */
function Redirect({ to }: { to: string }) {
  const loc = useLocation();
  const rest = loc.pathname.split('/').slice(2).join('/');
  return <Navigate to={`${to}${rest ? `/${rest}` : ''}${loc.search}`} replace />;
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/library', element: <LibraryPage /> },
      { path: '/song/:id', element: <SongPage /> },
      { path: '/song/:id/edit', element: <EditSongPage /> },
      { path: '/lineups', element: <SetsPage /> },
      // Old addresses keep working.
      { path: '/sets', element: <Redirect to="/lineups" /> },
      { path: '/sets/:id', element: <Redirect to="/lineups" /> },
      { path: '/tools', element: <Redirect to="/studio" /> },
      { path: '/lineups/:id', element: <SetPage /> },
      { path: '/guide/:id', element: <GuidePage /> },
      { path: '/import', element: <ImportPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/live', lazy: lazy(() => import('./pages/LivePage'), 'LivePage') },
      { path: '/studio', lazy: lazy(() => import('./pages/ToolsPage'), 'ToolsPage') },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/help', element: <HelpPage /> },
      { path: '/install', element: <InstallPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/credits', element: <CreditsPage /> },
      { path: '/request', element: <RequestPage /> },
    ],
  },
  { path: '/present/:id', lazy: lazy(() => import('./pages/PresentPage'), 'PresentPage') },
  { path: '/live/:code', lazy: lazy(() => import('./pages/LivePage'), 'LiveFollowPage') },
  { path: '/admin', lazy: lazy(() => import('./pages/AdminPage'), 'AdminPage') },
]);

function useThemeAttr() {
  const theme = useSettings((s) => s.theme);
  useEffect(() => {
    const apply = () => {
      const t = resolvedTheme(theme);
      document.documentElement.dataset.theme = t;
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().split(/\s+/).join(',');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${bg})`);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

export function App() {
  useThemeAttr();
  const ready = useLibrary((s) => s.ready);
  useEffect(() => {
    void useLibrary.getState().load();
    void useUserData.getState().load();
    const onOnline = () => void useLibrary.getState().sync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  if (!ready)
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="h-8 w-8 rounded-full border-2 border-accent border-t-transparent animate-spin" aria-label="Loading" />
      </div>
    );
  return <RouterProvider router={router} />;
}
