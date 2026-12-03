import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Home, Library, ListMusic, Radio, AudioWaveform, Settings, Info, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { WelcomeTour } from './WelcomeTour';
import { LifeBuoy, Download } from 'lucide-react';
import { useInstall } from '../lib/install';

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/lineups', label: 'Lineups', icon: ListMusic },
  { to: '/live', label: 'Live', icon: Radio },
  { to: '/studio', label: 'Studio', icon: AudioWaveform },
];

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

export function Layout() {
  const { pathname } = useLocation();
  const online = useOnline();
  const installed = useInstall((s) => s.installed);
  // Full-screen reading views hide the mobile tab bar to give lyrics the room.
  const immersive = /^\/(song|present|guide)\//.test(pathname);

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col border-r border-line/60 bg-surface/50 sticky top-0 h-screen">
        <div className="px-6 pt-6 pb-8">
          <Logo />
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 h-11 px-3 rounded-xl font-medium transition ${
                  isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:text-ink hover:bg-raised'
                }`
              }
            >
              <Icon size={20} strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="px-3 pb-6 space-y-1">
          {!online && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted">
              <WifiOff size={14} /> Offline: everything still works
            </div>
          )}
          <NavLink to="/help" className={({ isActive }) => `flex items-center gap-3 h-10 px-3 rounded-xl hover:bg-raised ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`}>
            <LifeBuoy size={18} /> Help & Guide
          </NavLink>
          {!installed && (
            <NavLink to="/install" className="flex items-center gap-3 h-10 px-3 rounded-xl text-accent font-medium hover:bg-raised">
              <Download size={18} /> Install app
            </NavLink>
          )}
          <ThemeToggle withLabel />
          <NavLink to="/settings" className="flex items-center gap-3 h-10 px-3 rounded-xl text-muted hover:text-ink hover:bg-raised">
            <Settings size={18} /> Settings
          </NavLink>
          <NavLink to="/about" className="flex items-center gap-3 h-10 px-3 rounded-xl text-muted hover:text-ink hover:bg-raised">
            <Info size={18} /> About & Credits
          </NavLink>
        </div>
      </aside>

      <main className={`flex-1 min-w-0 ${immersive ? '' : 'pb-24 md:pb-0'}`}>
        <Outlet />
      </main>
      <WelcomeTour />

      {/* Mobile bottom tabs */}
      {!immersive && (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-line/60 safe-bottom">
          <div className="grid grid-cols-5">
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
          </div>
        </nav>
      )}
    </div>
  );
}
