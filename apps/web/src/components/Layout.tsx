import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Home, Library, ListMusic, Radio, AudioWaveform, BookOpen, Settings, Info, WifiOff, Menu, X, LifeBuoy, Download, Church, Clapperboard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { Logo, LogoMark } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { TextSizePicker } from './ui';
import { IS_APP } from '../lib/platform';
import { WelcomeTour } from './WelcomeTour';
import { useInstall } from '../lib/install';

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/lineups', label: 'Lineups', icon: ListMusic },
  { to: '/live', label: 'Lead', icon: Radio },
  { to: '/studio', label: 'Studio', icon: AudioWaveform },
];
/** In the sidebar / menu only (the phone tab bar keeps 5). */
const NAV_MORE = [{ to: '/bible', label: 'Bible', icon: BookOpen, end: false }, { to: '/create', label: 'Create', icon: Clapperboard, end: false }];

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** The sidebar's contents, shared by the desktop column and the phone/tablet drawer. */
function SidebarContent({ onClose }: { onClose?: () => void }) {
  const online = useOnline();
  const installed = useInstall((s) => s.installed);
  const row = (active: boolean) =>
    `flex items-center gap-3 h-11 px-3 rounded-xl font-medium transition ${
      active ? 'bg-accent/15 text-accent' : 'text-muted hover:text-ink hover:bg-raised'
    }`;
  const heading = 'px-3 pt-4 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted/70';
  return (
    <>
      <div className={`px-5 flex items-center border-b border-line/40 ${onClose ? 'py-4' : 'pt-6 pb-5'}`}>
        <div className="flex-1 min-w-0">
          <Logo />
        </div>
        {onClose && (
          <button className="icon-btn h-10 w-10 -mr-2 shrink-0" onClick={onClose} aria-label="Close menu">
            <X size={20} />
          </button>
        )}
      </div>
      {/* One scroll area for everything, so nothing is squeezed into a tiny box on short screens. */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-6 safe-bottom flex flex-col">
        <nav className="space-y-0.5 pt-2" aria-label="Main">
          {[...NAV, ...NAV_MORE].map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => row(isActive)}>
              <Icon size={20} strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="md:mt-auto">
          <div className={heading}>Church</div>
          <div className="space-y-0.5">
            <NavLink to='/church' className={({ isActive }) => row(isActive)}>
              <Church size={20} /> Welcome loop
            </NavLink>
            <NavLink to='/help' className={({ isActive }) => row(isActive)}>
              <LifeBuoy size={20} /> Help & Guide
            </NavLink>
          </div>
          <div className={heading}>App</div>
          <div className="space-y-0.5">
            <NavLink to='/settings' className={({ isActive }) => row(isActive)}>
              <Settings size={20} /> Settings
            </NavLink>
            <ThemeToggle withLabel />
            <div className="flex items-center gap-3 px-3 py-1.5">
              <span className="text-muted font-medium flex-1 whitespace-nowrap">Text size</span>
              <TextSizePicker />
            </div>
            <NavLink to='/about' className={({ isActive }) => row(isActive)}>
              <Info size={20} /> About & Credits
            </NavLink>
            {IS_APP ? (
              <NavLink to='/install' className={({ isActive }) => row(isActive)}>
                <Download size={20} /> New version?
              </NavLink>
            ) : (
              <NavLink to='/install' className="flex items-center gap-3 h-11 px-3 rounded-xl font-medium text-accent hover:bg-raised">
                <Download size={20} /> {installed ? 'Download the app' : 'Install app'}
              </NavLink>
            )}
          </div>
          {!online && (
            <div className="flex items-center gap-2 px-3 pt-3 text-xs text-muted">
              <WifiOff size={14} /> Offline: everything still works
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  useBackCloses(() => setDrawer(false), drawer);
  // Full-screen reading views hide the mobile tab bar to give lyrics the room. Import screens too:
  // their "Add songs" bar sits at the bottom, where the tab bar would cover it.
  const immersive = /^\/(song|present|guide)\//.test(pathname) || /^\/library\/import(\/|$)/.test(pathname);
  // Home has its own header with the logo (and its own ☰), so the top bar would repeat it.
  const topBar = !immersive && pathname !== '/';
  useEffect(() => {
    const open = () => setDrawer(true);
    window.addEventListener('psalter:open-menu', open);
    return () => window.removeEventListener('psalter:open-menu', open);
  }, []);

  // Close the drawer after navigating, and with the Escape key.
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col border-r border-line/60 bg-surface/50 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Phone & tablet sidebar (slide-in drawer) */}
      <div className={`no-print md:hidden fixed inset-0 z-[60] ${drawer ? '' : 'pointer-events-none'}`} aria-hidden={!drawer}>
        <div
          className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 ${drawer ? 'opacity-100' : 'opacity-0'}`}
          onClick={() => setDrawer(false)}
        />
        <aside
          role="dialog"
          aria-label="Menu"
          className={`absolute inset-y-0 left-0 w-[82%] max-w-xs flex flex-col bg-surface border-r border-line/60 shadow-lift transition-transform duration-200 ease-out ${
            drawer ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {drawer && <SidebarContent onClose={() => setDrawer(false)} />}
        </aside>
      </div>

      <main className={`flex-1 min-w-0 overflow-x-clip ${immersive ? '' : 'pb-24 md:pb-0'}`}>
        {/* Phone & tablet top bar: ☰ opens the menu (sidebar). Scrolls away with the page. */}
        {topBar && (
          <div className="app-topbar no-print md:hidden flex items-center gap-1 h-12 px-2 border-b border-line/40 bg-surface/60">
            <button className="icon-btn h-10 w-10" onClick={() => setDrawer(true)} aria-label="Open menu" title="Menu">
              <Menu size={22} />
            </button>
            <Link to="/" className="flex items-center gap-2 min-w-0" aria-label="Psalter home">
              <LogoMark size={26} />
              <span className="font-serif text-[1.05rem] font-semibold tracking-[0.18em]">PSALTER</span>
            </Link>
          </div>
        )}
        <Outlet />
      </main>
      <WelcomeTour />

      {/* Phone & tablet bottom tabs (the menu is the ☰ at the top left) */}
      {!immersive && (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-line/60 safe-bottom">
          <div className="grid grid-cols-5">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 h-16 text-[0.6875rem] font-medium transition ${
                    isActive ? 'text-accent' : 'text-muted'
                  }`
                }
              >
                <Icon size={22} />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
