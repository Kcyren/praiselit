import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Home, Library, ListMusic, Radio, AudioWaveform, BookOpen, Settings, Info, WifiOff, Menu, X, LifeBuoy, Download, Church } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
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
const NAV_MORE = [{ to: '/bible', label: 'Bible', icon: BookOpen, end: false }];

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
  const small = 'flex items-center gap-3 h-11 px-3 rounded-xl hover:bg-raised';
  return (
    <>
      <div className="px-6 pt-6 pb-8 flex items-center">
        <div className="flex-1">
          <Logo />
        </div>
        {onClose && (
          <button className="icon-btn h-10 w-10 -mr-2" onClick={onClose} aria-label="Close menu">
            <X size={20} />
          </button>
        )}
      </div>
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {[...NAV, ...NAV_MORE].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 h-12 md:h-11 px-3 rounded-xl font-medium transition ${
                isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:text-ink hover:bg-raised'
              }`
            }
          >
            <Icon size={20} strokeWidth={2} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="px-3 pb-6 space-y-1 safe-bottom">
        {!online && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted">
            <WifiOff size={14} /> Offline: everything still works
          </div>
        )}
        <NavLink to="/help" className={({ isActive }) => `${small} ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`}>
          <LifeBuoy size={18} /> Help & Guide
        </NavLink>
        <NavLink to="/church" className={({ isActive }) => `${small} ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`}>
          <Church size={18} /> Church <Church size={18} /> Church & announcements welcome loop
        </NavLink>
        {!installed && (
          <NavLink to="/install" className={`${small} text-accent font-medium`}>
            <Download size={18} /> Install app
          </NavLink>
        )}
        <ThemeToggle withLabel />
        <NavLink to="/settings" className={({ isActive }) => `${small} ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`}>
          <Settings size={18} /> Settings
        </NavLink>
        <NavLink to="/about" className={({ isActive }) => `${small} ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`}>
          <Info size={18} /> About & Credits
        </NavLink>
      </div>
    </>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  // Full-screen reading views hide the mobile tab bar to give lyrics the room.
  const immersive = /^\/(song|present|guide)\//.test(pathname);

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

      <main className={`flex-1 min-w-0 ${immersive ? '' : 'pb-24 md:pb-0'}`}>
        <Outlet />
      </main>
      <WelcomeTour />

      {/* Phone & tablet bottom tabs (+ Menu opens the sidebar) */}
      {!immersive && (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-line/60 safe-bottom">
          <div className="grid grid-cols-6">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] font-medium transition ${
                    isActive ? 'text-accent' : 'text-muted'
                  }`
                }
              >
                <Icon size={22} />
                {label}
              </NavLink>
            ))}
            <button
              onClick={() => setDrawer(true)}
              className="flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] font-medium text-muted"
              aria-label="Open menu"
            >
              <Menu size={22} />
              Menu
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
