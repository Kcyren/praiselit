import { useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, Loader2 } from 'lucide-react';

interface Detector {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}

/**
 * Camera QR reader. Uses the phone's built-in barcode reader when there is one (Android Chrome),
 * otherwise a small JavaScript reader (iPhone). There's always a "paste the code" box too.
 */
export function QrScanner({ onResult, hint, allowPaste = true }: { onResult: (text: string) => void; hint?: string; allowPaste?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const [pasting, setPasting] = useState(false);
  const [typed, setTyped] = useState('');
  const done = useRef(false);
  const cb = useRef(onResult);
  cb.current = onResult;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const finish = (text: string) => {
      if (done.current) return;
      done.current = true;
      navigator.vibrate?.(40);
      cb.current(text);
    };
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(location.protocol === 'http:' && location.hostname !== 'localhost'
          ? 'The camera only works in the installed Psalter app (or an https page). Paste the code instead.'
          : 'This browser can’t use the camera. Paste the code instead.');
        setStarting(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setError('Camera blocked. Allow the camera for Psalter in your browser settings, or paste the code instead.');
        setStarting(false);
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      setStarting(false);
      const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      let detector: Detector | null = null;
      try {
        if (BD) detector = new BD({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
      const jsQR = detector ? null : (await import('jsqr')).default;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let busy = false;
      const tick = async () => {
        if (stopped || done.current) return;
        if (!busy && v.readyState >= 2 && v.videoWidth) {
          busy = true;
          try {
            if (detector) {
              const found = await detector.detect(v);
              if (found[0]?.rawValue) finish(found[0].rawValue);
            } else if (jsQR && ctx) {
              const scale = Math.min(1, 720 / v.videoWidth);
              canvas.width = Math.round(v.videoWidth * scale);
              canvas.height = Math.round(v.videoHeight * scale);
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
              if (r?.data) finish(r.data);
            }
          } catch {
            /* keep trying */
          }
          busy = false;
        }
        raf = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="space-y-3">
      {!error ? (
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-w-xs mx-auto">
          <video ref={video} className="w-full h-full object-cover" playsInline muted />
          <div className="absolute inset-8 border-4 border-white/80 rounded-2xl pointer-events-none" />
          {starting && <div className="absolute inset-0 grid place-items-center text-white"><Loader2 className="animate-spin" /></div>}
        </div>
      ) : (
        <div className="card p-4 text-sm flex gap-2"><Camera size={18} className="shrink-0 text-muted" /> {error}</div>
      )}
      {hint && <p className="text-sm text-muted text-center">{hint}</p>}
      {allowPaste && (
        pasting || error ? (
          <div className="flex gap-2">
            <input className="input flex-1 font-mono text-xs" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Paste the code here" />
            <button className="btn-primary" disabled={!typed.trim()} onClick={() => cb.current(typed.trim())}>Use</button>
          </div>
        ) : (
          <button className="btn-ghost w-full text-sm" onClick={() => setPasting(true)}><ClipboardPaste size={16} /> No camera? Paste the code instead</button>
        )
      )}
    </div>
  );
}
