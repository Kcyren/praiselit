import { useState } from 'react';
import { Guitar, Mic2, MonitorPlay, Users, Search, ListMusic, Radio, AudioWaveform, Sun, Moon, Check, ArrowRight } from 'lucide-react';
import { useSettings } from '../lib/settings';
import { LogoMark } from './Logo';
import { TextSizePicker } from './ui';

type Role = 'musician' | 'leader' | 'media' | 'member';

const ROLES: { value: Role; icon: React.ReactNode; title: string; desc: string; mode: 'chords' | 'lyrics' }[] = [
  { value: 'musician', icon: <Guitar size={22} />, title: 'Musician', desc: 'Chords, transpose, tuner', mode: 'chords' },
  { value: 'leader', icon: <Mic2 size={22} />, title: 'Worship leader', desc: 'Plan lineups, lead live', mode: 'chords' },
  { value: 'media', icon: <MonitorPlay size={22} />, title: 'Media / slides', desc: 'Slides and projector', mode: 'lyrics' },
  { value: 'member', icon: <Users size={22} />, title: 'Church member', desc: 'Lyrics to sing along', mode: 'lyrics' },
];

const FEATURES = [
  { icon: <Search size={20} />, title: 'Library', body: 'Search any song by title or by a line of the lyrics.' },
  { icon: <ListMusic size={20} />, title: 'Lineups', body: 'Plan 3 praises + 1 worship, then make slides in one tap.' },
  { icon: <Radio size={20} />, title: 'Lead', body: 'The leader moves the song and every phone follows.' },
  { icon: <AudioWaveform size={20} />, title: 'Studio', body: 'Auto tuner, metronome, worship pads and pitch pipe.' },
];

/** First-run welcome: 3 short steps. Sets sensible defaults for the person's role. */
export function WelcomeTour() {
  const { onboarded, role, theme, set } = useSettings();
  const [step, setStep] = useState(0);
  if (onboarded) return null;
  const finish = () => set({ onboarded: true });
  const isLight = theme === 'light';

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm grid place-items-end sm:place-items-center" role="dialog" aria-label="Welcome to Psalter">
      <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-3xl px-5 pt-5 pb-4 sm:p-7 safe-bottom max-h-[94dvh] overflow-y-auto overscroll-contain">
        {/* progress */}
        <div className="flex gap-1.5 mb-4 sm:mb-6">
          {[0, 1, 2].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-accent' : 'bg-raised'}`} />)}
        </div>

        {step === 0 && (
          <div>
            <LogoMark size={44} />
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold mt-3">Welcome to Psalter</h2>
            <p className="text-sm sm:text-base text-muted mt-1">Songs of worship for the whole church. No account needed, and it works offline.</p>
            <ul className="mt-4 space-y-2.5">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex gap-3">
                  <div className="h-8 w-8 shrink-0 icon-tile [&_svg]:h-4 [&_svg]:w-4">{f.icon}</div>
                  <div className="text-sm"><b>{f.title}</b>: <span className="text-muted">{f.body}</span></div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 1 && (
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold">How will you use Psalter?</h2>
            <p className="text-muted text-sm mt-1">We’ll set things up for you. You can change everything later.</p>
            <div className="grid grid-cols-2 gap-2 mt-4">
              {ROLES.map((r) => (
                <button key={r.value} onClick={() => set({ role: r.value, chordMode: r.mode })}
                  className={`relative rounded-2xl p-3 sm:p-4 text-left border-2 transition ${role === r.value ? 'border-accent bg-accent/10' : 'border-line/60 hover:border-line'}`}>
                  {role === r.value && <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-accent text-accent-ink grid place-items-center"><Check size={12} strokeWidth={3} /></span>}
                  <div className="text-accent">{r.icon}</div>
                  <div className="font-semibold mt-2">{r.title}</div>
                  <div className="text-xs text-muted">{r.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold">Look &amp; text size</h2>
            <p className="text-muted text-sm mt-1">Dark is easy on the eyes on stage. Light is great in daylight. Switch anytime with the ☀/☾ button.</p>
            <div className="grid grid-cols-2 gap-3 mt-4">
              {([['dark', 'Dark', <Moon key="m" size={18} />, '#1C1C1E', '#F4EEE2'], ['light', 'Light', <Sun key="s" size={18} />, '#EDF1F7', '#1C2230']] as const).map(([v, label, icon, bg, fg]) => (
                <button key={v} onClick={() => set({ theme: v })} className={`rounded-2xl p-2 border-2 transition ${(v === 'light') === isLight ? 'border-accent' : 'border-line/60'}`}>
                  <div className="rounded-xl h-20 sm:h-24 p-3 text-left" style={{ background: bg, color: fg }}>
                    <div className="text-[0.625rem] font-bold" style={{ color: v === 'dark' ? '#ECBE64' : '#B0600A' }}>G &nbsp;&nbsp;&nbsp;&nbsp; C</div>
                    <div className="font-serif text-sm">Amazing grace</div>
                    <div className="mt-2 h-1.5 w-12 rounded-full" style={{ background: v === 'dark' ? '#E0B15A' : '#A8741A' }} />
                  </div>
                  <div className="flex items-center justify-center gap-1.5 mt-2 font-medium text-sm">{icon} {label}</div>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 flex-wrap mt-4">
              <span className="font-medium text-sm">Text size</span>
              <TextSizePicker />
            </div>
            <p className="text-xs text-muted mt-3">Tip: install Psalter to your home screen to use it like an app. See <b>Help & Guide</b>.</p>
          </div>
        )}

        <div className="flex items-center gap-2 mt-5 sm:mt-7">
          <button className="btn-ghost text-muted" onClick={finish}>Skip</button>
          <div className="flex-1" />
          {step > 0 && <button className="btn-soft" onClick={() => setStep(step - 1)}>Back</button>}
          {step < 2 ? (
            <button className="btn-primary" onClick={() => setStep(step + 1)}>Next <ArrowRight size={18} /></button>
          ) : (
            <button className="btn-primary" onClick={finish}>Get started <ArrowRight size={18} /></button>
          )}
        </div>
      </div>
    </div>
  );
}
