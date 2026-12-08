import { Link } from 'react-router-dom';
import { ChevronRight, Info, ScrollText, Trash2, Send, Sparkles, LifeBuoy, Church, Megaphone, FileText } from 'lucide-react';
import { useSettings, type Theme, type LyricFont } from '../lib/settings';
import { useUserData } from '../lib/userdata';
import { PageHeader, Segmented, Toggle, TextSizePicker } from '../components/ui';
import { BackupCard } from '../components/BackupCard';
import { HymnPackSetting } from '../components/HymnPack';
import { DOWNLOADS_URL } from '../lib/platform';

const THEMES: { value: Theme; label: string; swatch: string }[] = [
  { value: 'system', label: 'Auto', swatch: 'linear-gradient(135deg,#0E1726 50%,#EDF1F7 50%)' },
  { value: 'dark', label: 'Dark', swatch: '#0E1726' },
  { value: 'light', label: 'Light', swatch: '#EDF1F7' },
  { value: 'stage', label: 'Stage (OLED)', swatch: '#000' },
  { value: 'bonfire', label: 'Bonfire', swatch: 'linear-gradient(135deg,#fff 50%,#ffe600 50%)' },
];

export function SettingsPage() {
  const s = useSettings();
  const clearHistory = useUserData((u) => u.clearHistory);

  return (
    <div className="max-w-2xl mx-auto pb-10">
      <PageHeader title="Settings" subtitle="Saved on this device only, no account needed" />
      <div className="px-4 md:px-8 space-y-6">
        <Group title="Appearance">
          <div className="p-4">
            <div className="font-medium mb-3">Theme</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => s.set({ theme: t.value })}
                  className={`rounded-xl p-2 border-2 transition ${s.theme === t.value ? 'border-accent' : 'border-transparent hover:border-line'}`}
                >
                  <div className="h-12 rounded-lg border border-line" style={{ background: t.swatch }} />
                  <div className="text-xs font-medium mt-1.5">{t.label}</div>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted mt-3">Stage uses pure black to save battery on OLED phones. Bonfire is for outdoors in bright sunlight.</p>
          </div>
          <div className="p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-medium">Text size</div>
                <div className="text-sm text-muted">Menus, buttons and lists across the app</div>
              </div>
              <TextSizePicker />
            </div>
          </div>
          <Row title="Lyrics font">
            <Segmented<LyricFont>
              size="sm"
              value={s.lyricFont}
              onChange={(v) => s.set({ lyricFont: v })}
              options={[
                { value: 'serif', label: <span className="font-serif">Serif</span> },
                { value: 'sans', label: <span className="font-sans">Sans</span> },
                { value: 'mono', label: <span className="font-mono">Mono</span> },
              ]}
            />
          </Row>
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium">Lyrics size</span>
              <span className="text-muted text-sm">{s.fontSize}px</span>
            </div>
            <input type="range" min={12} max={56} step={1} value={s.fontSize} onChange={(e) => s.set({ fontSize: Number(e.target.value) })} className="w-full accent-[rgb(var(--accent))]" aria-label="Font size" />
            <p className={`mt-3 font-serif`} style={{ fontSize: s.fontSize }}>Amazing grace, how sweet the sound</p>
          </div>
        </Group>

        <Group title="Your church">
          <Link to="/church" className="flex items-center gap-3 p-4 hover:bg-raised">
            <Church size={18} className="text-muted" /> <span className="flex-1">Church profile<span className="block text-sm text-muted">Name, logo, colours, service time</span></span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <Link to="/announcements" className="flex items-center gap-3 p-4 hover:bg-raised">
            <Megaphone size={18} className="text-muted" /> <span className="flex-1">Announcements<span className="block text-sm text-muted">Slides that loop before the service</span></span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <Link to="/slides" className="flex items-center gap-3 p-4 hover:bg-raised">
            <FileText size={18} className="text-muted" /> <span className="flex-1">My slide pages<span className="block text-sm text-muted">Prayer list, offering… type once, use in any lineup</span></span> <ChevronRight size={18} className="text-muted" />
          </Link>
        </Group>

        <Group title="Song library">
          <HymnPackSetting />
        </Group>

        <Group title="Songs">
          <Row title="Default view" sub="How songs open">
            <Segmented
              size="sm"
              value={s.chordMode}
              onChange={(v) => s.set({ chordMode: v })}
              options={[
                { value: 'chords', label: 'Chords' },
                { value: 'nashville', label: '1·4·5' },
                { value: 'lyrics', label: 'Lyrics' },
              ]}
            />
          </Row>
          <Row title="Show section labels" sub="Verse 1, Chorus, Bridge…">
            <Toggle label="Show section labels" checked={s.showSectionLabels} onChange={(v) => s.set({ showSectionLabels: v })} />
          </Row>
          <Row title="Keep screen awake" sub="While a song is open">
            <Toggle label="Keep screen awake" checked={s.keepAwake} onChange={(v) => s.set({ keepAwake: v })} />
          </Row>
          <Row title="Auto-scroll pace" sub={`One line every ${s.beatsPerLine} beats`}>
            <Segmented
              size="sm"
              value={String(s.beatsPerLine)}
              onChange={(v) => s.set({ beatsPerLine: Number(v) })}
              options={[
                { value: '4', label: 'Fast' },
                { value: '8', label: 'Normal' },
                { value: '12', label: 'Slow' },
              ]}
            />
          </Row>
        </Group>

        <Group title="Help & tips">
          <Row title="Show tips" sub="Short hints at the top of each screen. Off: tips shrink to a small “?” link you can tap anytime.">
            <Toggle label="Show tips" checked={s.showTips} onChange={(v) => s.set({ showTips: v, ...(v ? { dismissedTips: [] } : {}) })} />
          </Row>
          <button className="w-full flex items-center gap-3 p-4 hover:bg-raised text-left" onClick={() => s.set({ onboarded: false })}>
            <Sparkles size={18} className="text-muted" /> Replay the welcome tour
          </button>
          <Link to="/help" className="flex items-center gap-3 p-4 hover:bg-raised">
            <LifeBuoy size={18} className="text-muted" /> <span className="flex-1">Help & Guide</span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <Link to="/help/connect" className="flex items-center gap-3 p-4 hover:bg-raised">
            <LifeBuoy size={18} className="text-muted" /> <span className="flex-1">How to connect (projector, TranScreen, OBS, no internet)</span> <ChevronRight size={18} className="text-muted" />
          </Link>
        </Group>

        <Group title="Data">
          <BackupCard />
          <button className="w-full flex items-center gap-3 p-4 hover:bg-raised text-left" onClick={() => confirm('Clear recently opened songs?') && clearHistory()}>
            <Trash2 size={18} className="text-muted" /> Clear history
          </button>
          <Link to="/request" className="flex items-center gap-3 p-4 hover:bg-raised">
            <Send size={18} className="text-muted" /> <span className="flex-1">Request a song</span> <ChevronRight size={18} className="text-muted" />
          </Link>
        </Group>

        <Group title="About">
          <Link to="/about" className="flex items-center gap-3 p-4 hover:bg-raised">
            <Info size={18} className="text-muted" /> <span className="flex-1">About Psalter</span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <Link to="/credits" className="flex items-center gap-3 p-4 hover:bg-raised">
            <ScrollText size={18} className="text-muted" /> <span className="flex-1">Credits & copyright</span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <Link to="/terms" className="flex items-center gap-3 p-4 hover:bg-raised">
            <ScrollText size={18} className="text-muted" /> <span className="flex-1">Terms of Use & privacy</span> <ChevronRight size={18} className="text-muted" />
          </Link>
          <a href={DOWNLOADS_URL} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4 hover:bg-raised">
            <Info size={18} className="text-muted" /> <span className="flex-1">Version {__APP_VERSION__}</span> <span className="text-sm text-muted">Get the latest</span> <ChevronRight size={18} className="text-muted" />
          </a>
        </Group>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="section-title px-1 mb-2">{title}</h2>
      <div className="card divide-y divide-line/50 overflow-hidden">{children}</div>
    </section>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 p-4">
      <div className="flex-1 min-w-0">
        <div className="font-medium">{title}</div>
        {sub && <div className="text-sm text-muted">{sub}</div>}
      </div>
      {children}
    </div>
  );
}
