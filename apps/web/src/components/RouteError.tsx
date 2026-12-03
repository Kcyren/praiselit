import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { Home, RefreshCw, SearchX, TriangleAlert } from 'lucide-react';

/** Friendly "page not found" for a mistyped or old link. */
export function NotFound() {
  return (
    <div className="min-h-[70vh] grid place-items-center px-6 text-center">
      <div className="max-w-sm space-y-4">
        <div className="h-14 w-14 icon-tile mx-auto"><SearchX size={26} /></div>
        <h1 className="text-2xl font-semibold font-serif">Page not found</h1>
        <p className="text-muted">This link may be old or mistyped. Your songs and lineups are safe on this device.</p>
        <div className="flex gap-2 justify-center">
          <Link to="/" className="btn-primary"><Home size={16} /> Home</Link>
          <Link to="/library" className="btn-soft">Open Library</Link>
        </div>
      </div>
    </div>
  );
}

/** Shown if a screen crashes or (after an update) can't load. Never the raw developer error. */
export function RouteError() {
  const err = useRouteError();
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFound />;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  // A new version was deployed and this phone still has the old page list: reloading fixes it.
  const stale = /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError/i.test(msg);
  return (
    <div className="min-h-screen grid place-items-center px-6 text-center bg-bg text-ink">
      <div className="max-w-sm space-y-4">
        <div className="h-14 w-14 icon-tile mx-auto"><TriangleAlert size={26} /></div>
        <h1 className="text-2xl font-semibold font-serif">{stale ? 'Psalter was updated' : 'Something went wrong'}</h1>
        <p className="text-muted">
          {stale ? 'Reload to get the newest version.' : 'Reload to try again. Your songs and lineups are safe on this device.'}
        </p>
        <div className="flex gap-2 justify-center">
          <button className="btn-primary" onClick={() => location.reload()}><RefreshCw size={16} /> Reload</button>
          <a href="/" className="btn-soft"><Home size={16} /> Home</a>
        </div>
        {!stale && msg && <p className="text-xs text-muted font-mono break-words opacity-70">{msg.slice(0, 200)}</p>}
      </div>
    </div>
  );
}
