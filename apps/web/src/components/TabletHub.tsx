import { useEffect, useState } from 'react';
import { Tablet } from 'lucide-react';
import { canBeHub, startTabletHub, stopTabletHub, tabletHubStatus, tabletHubWanted, type NativeHub } from '../lib/nativeHub';

/** Android app: switch "this tablet / phone is the hub" on or off, and show the address for phones. */
export function TabletHubSwitch({ code, compact, showAddress = true, onChange }: { code?: string; compact?: boolean; showAddress?: boolean; onChange?: (on: boolean) => void }) {
  const [on, setOn] = useState(tabletHubWanted());
  const [info, setInfo] = useState<NativeHub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!on) return setInfo(null);
    let live = true;
    const check = () => void tabletHubStatus().then((i) => live && setInfo(i));
    check();
    // The address changes when the hotspot is switched on or another Wi-Fi is joined.
    const t = setInterval(check, 4000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [on]);

  if (!canBeHub())
    return <p className="text-sm text-muted">This app version can&apos;t be the hub yet. Update the Psalter app, or use the laptop hub.</p>;

  const toggle = async (want: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (want) setInfo(await startTabletHub());
      else await stopTabletHub();
      setOn(want);
      onChange?.(want);
    } catch (e) {
      setError(`The hub couldn't start: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  const ip = info?.running ? info.ips[0] : undefined;

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-3 rounded-xl bg-raised p-3 cursor-pointer">
        <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
        <span className="text-sm">
          <b className="flex items-center gap-1.5"><Tablet size={15} /> This tablet is the hub</b>
          <span className="block text-xs text-muted">Keep Psalter open with the screen on while people are connected.</span>
        </span>
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
      {on && info && !ip && (
        <p className="text-sm text-praise">Not on a Wi-Fi or hotspot yet. Turn on this tablet&apos;s <b>hotspot</b> (or join the church Wi-Fi). The address shows here.</p>
      )}
      {ip && showAddress && (
        <div className="rounded-2xl bg-raised p-3 text-center">
          <div className="text-xs font-semibold text-muted uppercase tracking-wider">Address for phones</div>
          <div className={`font-mono font-bold tracking-wide mt-1 break-all ${compact ? 'text-2xl' : 'text-3xl'}`}>{ip}:{info!.port}</div>
          <p className="text-xs text-muted mt-1">
            Phones join this tablet&apos;s hotspot (or the same Wi-Fi), open <b>Chrome</b>, type this, tap <b>Lead</b>
            {code ? <> and type the code <span className="font-mono font-bold">{code}</span></> : ' and type the code'}.
          </p>
        </div>
      )}
    </div>
  );
}
