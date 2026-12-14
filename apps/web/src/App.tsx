import { useEffect } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { NotFound, RouteError } from './components/RouteError';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { SongPage } from './pages/SongPage';
import { SetsPage } from './pages/SetsPage';

// Heavier, less-frequent screens load on demand (still precached for offline by the service worker).
const lazy = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => async () => ({ Component: (await load())[name] });
import { useLibrary } from './lib/library';
import { UpdateToast } from './components/UpdateToast';
import { useUserData } from './lib/userdata';
import { useChurch } from './lib/church';
import { usePages } from './lib/pages';
import { resolvedTheme, useSettings } from './lib/settings';
import { useSidewaysFullScreen } from './lib/fullscreen';
import { seedBackStack } from './lib/backStack';

/** Redirect an old path prefix to its new name, keeping the rest of the path and the query. */
function Redirect({ to }: { to: string }) {
  const loc = useLocation();
  const rest = loc.pathname.split('/').slice(2).join('/');
  return <Navigate to={`${to}${rest ? `/${rest}` : ''}${loc.search}`} replace />;
}

// Before the router reads the address: give back somewhere to go when opened straight onto an inner screen.
seedBackStack();

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/library', element: <LibraryPage /> },
      { path: '/library/import', lazy: lazy(() => import('./pages/ImportSongsPage'), 'ImportSongsPage') },
      { path: '/library/import/ppt', lazy: lazy(() => import('./pages/PptImportPage'), 'PptImportPage') },
      { path: '/song/:id', element: <SongPage /> },
      { path: '/song/:id/edit', lazy: lazy(() => import('./pages/EditSongPage'), 'EditSongPage') },
      { path: '/lineups', element: <SetsPage /> },
      // Old addresses keep working.
      { path: '/sets', element: <Redirect to="/lineups" /> },
      { path: '/sets/:id', element: <Redirect to="/lineups" /> },
      { path: '/tools', element: <Redirect to="/studio" /> },
      { path: '/lineups/:id', lazy: lazy(() => import('./pages/SetPage'), 'SetPage') },
      { path: '/guide/:id', lazy: lazy(() => import('./pages/GuidePage'), 'GuidePage') },
      { path: '/import', lazy: lazy(() => import('./pages/ImportPage'), 'ImportPage') },
      { path: '/terms', lazy: lazy(() => import('./pages/TermsPage'), 'TermsPage') },
      { path: '/live', lazy: lazy(() => import('./pages/LivePage'), 'LivePage') },
      { path: '/studio', lazy: lazy(() => import('./pages/ToolsPage'), 'ToolsPage') },
      { path: '/settings', lazy: lazy(() => import('./pages/SettingsPage'), 'SettingsPage') },
      { path: '/help', lazy: lazy(() => import('./pages/HelpPage'), 'HelpPage') },
      { path: '/bible', lazy: lazy(() => import('./pages/BiblePage'), 'BiblePage') },
      { path: '/help/connect', lazy: lazy(() => import('./pages/ConnectGuidePage'), 'ConnectGuidePage') },
      { path: '/install', lazy: lazy(() => import('./pages/InstallPage'), 'InstallPage') },
      { path: '/about', lazy: lazy(() => import('./pages/AboutPage'), 'AboutPage') },
      { path: '/credits', lazy: lazy(() => import('./pages/CreditsPage'), 'CreditsPage') },
      { path: '/request', lazy: lazy(() => import('./pages/RequestPage'), 'RequestPage') },
      { path: '/church', lazy: lazy(() => import('./pages/ChurchPage'), 'ChurchPage') },
      { path: '/announcements', lazy: lazy(() => import('./pages/AnnouncementsPage'), 'AnnouncementsPage') },
      { path: '/slides', lazy: lazy(() => import('./pages/SlidePagesPage'), 'SlidePagesPage') },
      { path: '/create', lazy: lazy(() => import('./pages/CreatePage'), 'CreatePage') },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/lineups/:id/slides', lazy: lazy(() => import('./pages/DeckEditorPage'), 'DeckEditorPage'), errorElement: <RouteError /> },
  { path: '/create/:id', lazy: lazy(() => import('./pages/DesignEditorPage'), 'CreateProjectPage'), errorElement: <RouteError /> },
  { path: '/present/:id', lazy: lazy(() => import('./pages/PresentPage'), 'PresentPage'), errorElement: <RouteError /> },
  { path: '/live/:code', lazy: lazy(() => import('./pages/LivePage'), 'LiveFollowPage'), errorElement: <RouteError /> },
  { path: '/announcements/play', lazy: lazy(() => import('./pages/AnnouncementsPage'), 'AnnouncementLoop'), errorElement: <RouteError /> },
  { path: '/admin', lazy: lazy(() => import('./pages/AdminPage'), 'AdminPage'), errorElement: <RouteError /> },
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
  // App-wide text size: every rem-based size (text, spacing, buttons) follows the root font size.
  const textSize = useSettings((s) => s.textSize);
  useEffect(() => {
    document.documentElement.dataset.text = textSize ?? 'medium';
  }, [textSize]);
}

export function App() {
  useThemeAttr();
  useSidewaysFullScreen();
  // Saved slide pages and the church profile load with the library, so every screen sees their latest version.
  const libraryReady = useLibrary((s) => s.ready);
  const pagesReady = usePages((s) => s.loaded);
  const churchReady = useChurch((s) => s.loaded);
  const ready = libraryReady && pagesReady && churchReady;
  useEffect(() => {
    void useLibrary.getState().load();
    void useUserData.getState().load();
    void useChurch.getState().load();
    void usePages.getState().load();
    const onOnline = () => void useLibrary.getState().sync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // The loading screen in index.html stays up until the library is ready (and long enough for the animation to play).
  useEffect(() => {
    if (!ready) return;
    const splash = document.getElementById('splash');
    if (!splash) return;
    const shownFor = performance.now();
    const t = window.setTimeout(() => {
      splash.classList.add('hide');
      window.setTimeout(() => splash.remove(), 500);
    }, Math.max(0, 1400 - shownFor));
    return () => window.clearTimeout(t);
  }, [ready]);

  if (!ready) return null;
  return (
    <>
      <RouterProvider router={router} />
      <UpdateToast />
    </>
  );
}
