import { webOrigin, IS_APP, DOWNLOADS_URL } from '../lib/platform';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Share, PlusSquare, CheckCircle2, MoreVertical, WifiOff, Smartphone, Copy, Check, Laptop, PackageOpen } from 'lucide-react';
import { detectPlatform, isIosNonSafari, useInstall, type Platform } from '../lib/install';
import { PageHeader, Segmented } from '../components/ui';
import { LogoMark } from '../components/Logo';

/** Free install guide: one-tap install where supported, clear steps everywhere else, and a QR to share. */
export function InstallPage() {
  const { deferred, installed, promptInstall } = useInstall();
  const [platform, setPlatform] = useState<Platform>(detectPlatform());
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const link = webOrigin();

  useEffect(() => {
    void QRCode.toDataURL(link, { margin: 1, width: 420, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setQr);
  }, [link]);

  return (
    <div className="max-w-2xl mx-auto pb-12">
      <PageHeader title="Install Psalter" subtitle="Free on Android, iPhone and laptops. No app store needed." />
      <div className="px-4 md:px-8 space-y-5">
        {installed ? (
          <div className="card p-6 flex items-center gap-4">
            <CheckCircle2 className="text-ok shrink-0" size={32} />
            <div>
              <div className="font-semibold text-lg">Psalter is installed on this device</div>
              <p className="text-sm text-muted">Open it from your home screen. It works offline.</p>
            </div>
          </div>
        ) : (
          <div className="card p-6 text-center">
            <div className="flex justify-center"><LogoMark size={64} /></div>
            <h2 className="font-serif text-2xl font-semibold mt-3">Get the Psalter app</h2>
            <p className="text-sm text-muted mt-1 flex items-center justify-center gap-1.5"><WifiOff size={14} /> Works offline · free · no account</p>
            {deferred ? (
              <button className="btn-primary h-14 px-8 text-base mt-5" onClick={() => void promptInstall()}>
                <Download size={20} /> Install app
              </button>
            ) : (
              <p className="text-sm mt-4">Follow the steps below for your phone.</p>
            )}
          </div>
        )}

        {/* Full apps with everything inside: they keep working even if the website address stops working. */}
        <div className="card p-5">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 icon-tile shrink-0"><PackageOpen size={20} /></div>
            <div className="min-w-0">
              <div className="font-semibold">{IS_APP ? 'Get the newest version' : 'Download the full app'}</div>
              <p className="text-sm text-muted mt-0.5">
                The whole of Psalter in one file for Android or Windows. It doesn't need this website, so it keeps working
                even if the web address ever stops working. Your songs and lineups stay on your device.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
            <a className="btn-primary" href={DOWNLOADS_URL} target="_blank" rel="noreferrer">
              <Smartphone size={18} /> Android (.apk)
            </a>
            <a className="btn-soft" href={DOWNLOADS_URL} target="_blank" rel="noreferrer">
              <Laptop size={18} /> Windows (.zip)
            </a>
          </div>
          <details className="mt-3 text-sm text-muted">
            <summary className="cursor-pointer font-medium text-ink">How to install the downloaded file</summary>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li><b>Android:</b> on the download page tap <b>Psalter-android.apk</b>, open it, and allow <i>Install unknown apps</i> for your browser when asked.</li>
              <li><b>Windows:</b> download <b>Psalter-Windows.zip</b>, right-click it and choose <i>Extract All</i>, then open the <b>Psalter</b> folder and double-click <b>Psalter.exe</b> (newer versions may come as <b>Psalter-Setup.exe</b>, which installs a Start menu icon). It includes the <b>church laptop hub</b>: open Psalter and phones on the same Wi-Fi or hotspot can join, with no internet and nothing else to install. If SmartScreen warns, choose <i>More info → Run anyway</i>.</li>
              <li>Your songs live on each device. Use <b>Settings → Backup</b> to move them between the website and the app.</li>
            </ul>
          </details>
        </div>

        <div className="flex justify-center">
          <Segmented value={platform} onChange={setPlatform} options={[
            { value: 'android', label: <span className="flex items-center gap-1.5"><Smartphone size={15} />Android</span> },
            { value: 'ios', label: <span className="flex items-center gap-1.5"><Smartphone size={15} />iPhone</span> },
            { value: 'desktop', label: <span className="flex items-center gap-1.5"><Laptop size={15} />Laptop</span> },
          ]} />
        </div>

        <ol className="card p-5 space-y-4">
          {platform === 'android' && (
            <>
              <Step n={1}>Open this page in <b>Chrome</b> (or Samsung Internet).</Step>
              <Step n={2}>Tap <b>Install app</b> above, or tap the <MoreVertical size={15} className="inline" /> menu at the top right and choose <b>Install app</b> / <b>Add to Home screen</b>.</Step>
              <Step n={3}>Tap <b>Install</b>. Psalter appears on your home screen with the gold cross icon.</Step>
            </>
          )}
          {platform === 'ios' && (
            <>
              {isIosNonSafari() && (
                <li className="rounded-xl bg-praise/15 text-praise text-sm p-3">You're in another app's browser. Copy the link below and open it in <b>Safari</b>. iPhone only installs apps from Safari.</li>
              )}
              <Step n={1}>Open this page in <b>Safari</b>.</Step>
              <Step n={2}>Tap the <b>Share</b> button <Share size={15} className="inline -mt-1" /> at the bottom of the screen.</Step>
              <Step n={3}>Scroll down and tap <b>Add to Home Screen</b> <PlusSquare size={15} className="inline -mt-1" />, then <b>Add</b>.</Step>
            </>
          )}
          {platform === 'desktop' && (
            <>
              <Step n={1}>Open this page in <b>Chrome</b> or <b>Edge</b>.</Step>
              <Step n={2}>Click <b>Install app</b> above, or the install icon <Download size={15} className="inline" /> at the right end of the address bar.</Step>
              <Step n={3}>Psalter opens in its own window: great for the projection laptop.</Step>
            </>
          )}
          <Step n={4}>Open Psalter <b>once while online</b> so it can save the songs. After that it works without internet.</Step>
        </ol>

        <section className="card p-5 text-center">
          <h3 className="font-semibold">Share Psalter with your church</h3>
          <p className="text-sm text-muted mt-1">Show this QR code on the screen or print it. People scan it with their camera to open Psalter.</p>
          {qr && <img src={qr} alt="QR code to open Psalter" className="w-52 h-52 mx-auto mt-4 rounded-2xl bg-white p-2" />}
          <div className="flex items-center gap-2 mt-4 max-w-sm mx-auto">
            <code className="flex-1 truncate rounded-lg bg-raised px-3 py-2 text-sm">{link}</code>
            <button className="btn-soft h-10" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-sm leading-relaxed">
      <span className="h-7 w-7 shrink-0 rounded-full icon-tile text-xs font-bold">{n}</span>
      <span className="pt-1">{children}</span>
    </li>
  );
}
