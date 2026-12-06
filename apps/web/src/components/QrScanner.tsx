import { useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, Loader2, SwitchCamera } from 'lucide-react';

const CAM_KEY = 'psalter-camera';

/** "Front camera", "Back camera", or the camera's own name (e.g. "HD Webcam", "USB Camera"). */
function camLabel(c: MediaDeviceInfo, i: number): string {
  const name = c.label || `Camera ${i + 1}`;
  if (/front|user|facing front/i.test(name)) return `Front camera${/\d/.test(name) ? ` (${name})` : ''}`;
  if (/back|rear|environment|facing back/i.test(name)) return `Back camera${/\d/.test(name) ? ` (${name})` : ''}`;
  return name;
}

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
  // Every camera on this device (laptop webcam, USB camera, phone front/back). The choice is remembered.
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState<string>(() => localStorage.getItem(CAM_KEY) ?? '');
  const [activeId, setActiveId] = useState('');
  const pickCam = (id: string) => {
    localStorage.setItem(CAM_KEY, id);
    setCamId(id);
  };
  const nextCam = () => {
    if (cams.length < 2) return;
    const i = cams.findIndex((c) => c.deviceId === (activeId || camId));
    const next = cams[(i + 1) % cams.length];
    if (next) pickCam(next.deviceId);
  };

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
      setStarting(true);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: camId ? { deviceId: { exact: camId } } : { facingMode: 'environment' },
          audio: false,
        });
      } catch {
        // The remembered camera was unplugged: fall back to any camera.
        try {
          if (!camId) throw new Error('no camera');
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch {
          setError('Camera blocked or not found. Allow the camera for Psalter in your settings, or paste the code instead.');
          setStarting(false);
          return;
        }
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      setError(null);
      // Names of the cameras are only given once one is allowed, so list them now.
      void navigator.mediaDevices.enumerateDevices().then((all) => {
        if (stopped) return;
        const vids = all.filter((d) => d.kind === 'videoinput');
        setCams(vids);
        const using = stream?.getVideoTracks()[0]?.getSettings().deviceId;
        if (using) setActiveId(using);
      }).catch(() => undefined);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camId]);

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
      {cams.length > 1 && (
        <div className="flex gap-2 max-w-xs mx-auto">
          <select className="input flex-1 h-10 text-sm" value={activeId || camId} onChange={(e) => pickCam(e.target.value)} aria-label="Camera">
            {cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{camLabel(c, i)}</option>)}
          </select>
          <button type="button" className="btn-soft h-10 px-3 text-sm" onClick={nextCam} title="Switch camera (front / back)">
            <SwitchCamera size={16} /> Switch
          </button>
        </div>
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
