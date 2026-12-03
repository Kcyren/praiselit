import { useEffect } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useUpdate } from '../lib/update';

/** "New version available · Update now", and a one-time "Ready to work offline" notice. */
export function UpdateToast() {
  const { available, offlineReady, apply, dismiss } = useUpdate();
  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(dismiss, 6000);
    return () => clearTimeout(t);
  }, [offlineReady, dismiss]);
  // Never pop up on screens the congregation or a livestream sees.
  if ((!available && !offlineReady) || /[?&]role=(overlay|display|stage|audience)\b/.test(location.search)) return null;
  return (
    <div role="status" className="no-print fixed z-[70] bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md card p-3 pl-4 flex items-center gap-3 shadow-lift">
      <div className="h-9 w-9 icon-tile shrink-0">{available ? <RefreshCw size={17} /> : <WifiOff size={17} />}</div>
      <div className="flex-1 min-w-0 text-sm">
        <div className="font-semibold">{available ? 'New version of Psalter available' : 'Ready to work offline'}</div>
        <div className="text-muted text-xs">{available ? 'Update now to get the latest improvements. Takes a second.' : 'Psalter now works without internet on this device.'}</div>
      </div>
      {available && <button className="btn-primary h-9 px-3 text-sm" onClick={apply}>Update now</button>}
      <button className="icon-btn h-9 w-9" onClick={dismiss} aria-label="Close"><X size={16} /></button>
    </div>
  );
}
