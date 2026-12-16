import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Megaphone, Trash2, ChevronRight, Check } from 'lucide-react';
import { PageHeader, Toggle } from '../components/ui';
import { AnnouncementSlide } from '../components/AnnouncementSlide';
import { Tip } from '../components/Tip';
import { ServiceWeek } from '../components/ServiceWeek';
import { shrinkImage, useChurch, type ChurchProfile } from '../lib/church';

const SWATCHES = ['#14233D', '#1F3A5F', '#0F5132', '#5B2333', '#4A2C6F', '#7A4B12', '#2D2D2D', '#B8860B', '#C2410C', '#0E7490'];

/** Church profile: name, logo, colours, welcome text, service time, CCLI. Saved on this device. */
export function ChurchPage() {
  const { profile, saveProfile, loaded } = useChurch();
  const [draft, setDraft] = useState<ChurchProfile>(profile);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  // Take the stored profile once it has loaded; after that the form is the source of truth.
  useEffect(() => {
    if (loaded) setDraft(useChurch.getState().profile);
  }, [loaded]);

  // Save shortly after each change (no Save button to forget).
  // Edits to several fields in quick succession are collected, so none is lost.
  const timer = useRef<number>();
  const pending = useRef<Partial<ChurchProfile>>({});
  const change = (patch: Partial<ChurchProfile>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setSaved(false);
    pending.current = { ...pending.current, ...patch };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const p = pending.current;
      pending.current = {};
      await saveProfile(p);
      setSaved(true);
    }, 400);
  };
  // Leaving the page right after typing still saves.
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (Object.keys(pending.current).length) void useChurch.getState().saveProfile(pending.current);
  }, []);

  const pickLogo = async (f?: File) => {
    if (!f) return;
    setErr('');
    try {
      change({ logo: await shrinkImage(f, 600, 'png') });
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  };

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader back title="Church profile" subtitle="Your church's name and look on slides, print and livestream. Saved on this device." />
      <div className="px-4 md:px-8 space-y-6">
        <Tip id="church-profile" title="Make Psalter yours">
          Add your church name and logo once. They appear on the <b>welcome slide</b>, <b>announcements</b>, <b>printed chord sheets</b>,
          the <b>livestream</b> and (if you turn it on) the first slide of every <b>PowerPoint</b>. Included in your backup file.
        </Tip>

        <section className="space-y-2">
          <h2 className="section-title px-1">Preview</h2>
          <AnnouncementSlide item={null} church={draft} className="rounded-2xl shadow-lift" />
          <p className="text-xs text-muted px-1 flex items-center gap-1.5">
            {saved ? <><Check size={13} className="text-ok" /> Saved on this device</> : 'Changes save automatically'}
          </p>
        </section>

        <section className="card p-4 md:p-5 space-y-4">
          <Field label="Church name">
            <input className="input" value={draft.name} placeholder="e.g. Grace Community Church" onChange={(e) => change({ name: e.target.value })} />
          </Field>
          <Field label="Tagline (optional)">
            <input className="input" value={draft.tagline} placeholder="e.g. A family of faith in Naga City" onChange={(e) => change({ tagline: e.target.value })} />
          </Field>
          <Field label="Welcome message">
            <textarea className="input min-h-[80px] py-2" value={draft.welcome} onChange={(e) => change({ welcome: e.target.value })} />
          </Field>

          <Field label="Logo">
            <div className="flex items-center gap-3">
              <div className="h-16 w-16 rounded-xl bg-raised grid place-items-center overflow-hidden shrink-0">
                {draft.logo ? <img src={draft.logo} alt="Church logo" className="max-h-full max-w-full object-contain" /> : <ImagePlus size={22} className="text-muted" />}
              </div>
              <button className="btn-soft" onClick={() => file.current?.click()}><ImagePlus size={16} /> {draft.logo ? 'Change logo' : 'Add logo'}</button>
              {draft.logo && <button className="icon-btn" aria-label="Remove logo" onClick={() => change({ logo: undefined })}><Trash2 size={18} /></button>}
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            <p className="text-xs text-muted mt-1.5">A PNG with a transparent background looks best.</p>
            {err && <p className="text-sm text-praise mt-1">{err}</p>}
          </Field>

          <Field label="Brand colour">
            <div className="flex flex-wrap items-center gap-2">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  aria-label={`Colour ${c}`}
                  onClick={() => change({ color: c })}
                  className={`h-9 w-9 rounded-full border-2 ${draft.color.toLowerCase() === c.toLowerCase() ? 'border-accent scale-110' : 'border-line/60'}`}
                  style={{ background: c }}
                />
              ))}
              <label className="h-9 px-3 rounded-full border-2 border-line/60 flex items-center gap-2 text-sm cursor-pointer">
                <input type="color" value={draft.color} onChange={(e) => change({ color: e.target.value })} className="h-5 w-5 bg-transparent" aria-label="Custom colour" />
                Custom
              </label>
            </div>
          </Field>
        </section>

        <section className="card p-4 md:p-5 space-y-4">
          <Field label="Service schedule, Monday to Sunday" hint="Psalter checks today's date and time and counts down to the next service on the welcome loop.">
            <ServiceWeek value={draft} onChange={(services) => change({ services })} />
          </Field>
          <Field label="CCLI Church Copyright Licence # (optional)" hint="Printed with song credits on slides, if your church has one.">
            <input className="input max-w-[220px]" inputMode="numeric" value={draft.ccli} placeholder="e.g. 1234567" onChange={(e) => change({ ccli: e.target.value.replace(/[^\d]/g, '') })} />
          </Field>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="font-medium">Welcome slide in PowerPoint</div>
              <div className="text-sm text-muted">Put your logo and name first in every exported deck.</div>
            </div>
            <Toggle label="Welcome slide in PowerPoint" checked={draft.pptWelcome} onChange={(v) => change({ pptWelcome: v })} />
          </div>
        </section>

        <Link to="/announcements" className="card p-4 flex items-center gap-3 hover:border-accent/50">
          <div className="h-10 w-10 icon-tile shrink-0"><Megaphone size={19} /></div>
          <div className="flex-1">
            <div className="font-semibold">Announcements</div>
            <div className="text-sm text-muted">Welcome, offering and event slides that loop before the service</div>
          </div>
          <ChevronRight size={18} className="text-muted" />
        </Link>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5" role="group" aria-label={label}>
      <div className="text-sm font-medium">{label}</div>
      {children}
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}
