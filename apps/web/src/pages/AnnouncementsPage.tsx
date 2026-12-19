import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Maximize, Pause, Play, Plus, Trash2, X, ChevronLeft, ChevronRight, Church, Pencil,
} from 'lucide-react';
import { PageHeader, Segmented, Toggle } from '../components/ui';
import { AnnouncementSlide } from '../components/AnnouncementSlide';
import { Tip } from '../components/Tip';
import { WelcomeLoop } from '../components/WelcomeLoop';
import { SlideView } from '../components/SlideView';
import { Presentation } from 'lucide-react';
import { useFullScreen } from '../lib/fullscreen';
import { ensureWelcomeDeck, isDesigned, realLineups, useLoopSlides, WELCOME_ID } from '../lib/welcomeDeck';
import { useSets } from '../lib/sets';
import { closeFullPage, openFullPage, useBackCloses } from '../lib/backStack';
import { DAY_NAMES, nextService, shrinkImage, useChurch, type Announcement, type ServiceSchedule } from '../lib/church';

/** The church's week plus every lineup's own date and time: the countdown goes to whichever comes first. */
function useSchedule(): ServiceSchedule {
  const { serviceTime, services } = useChurch((s) => s.profile);
  const sets = useSets((s) => s.sets);
  return useMemo(
    () => ({ serviceTime, services, dates: realLineups(sets).flatMap((f) => (f.scheduledAt?.includes('T') ? [{ at: f.scheduledAt, name: f.service }] : [])) }),
    [serviceTime, services, sets],
  );
}

const newId = () => Math.random().toString(36).slice(2, 10);

const STARTERS: Omit<Announcement, 'id'>[] = [
  { title: 'Welcome!', body: 'We are glad you are here. Please silence your phones.', layout: 'cover' },
  { title: 'Tithes & Offering', body: 'Give with a joyful heart.\nOffering boxes are at the back.', layout: 'cover' },
  { title: 'Prayer Meeting', body: 'Wednesday, 7:00 PM\nEveryone is welcome.', layout: 'cover' },
];

/** Make the announcement slides and the loop settings. */
export function AnnouncementsPage() {
  const { announcements, saveAnnouncements, loop, saveLoop, profile } = useChurch();
  const [editing, setEditing] = useState<Announcement | null>(null);
  const nav = useNavigate();
  const schedule = useSchedule();

  const update = (list: Announcement[]) => void saveAnnouncements(list);
  const move = (i: number, d: number) => {
    const list = [...announcements];
    const [x] = list.splice(i, 1);
    if (!x) return;
    list.splice(i + d, 0, x);
    update(list);
  };
  const playing = useLoopSlides();
  const designed = playing.filter(isDesigned);
  const visible = loop.designed ? designed.length : announcements.filter((a) => !a.hidden).length + (loop.showWelcome ? 1 : 0);
  /** Design the welcome slides like PowerPoint: the slide editor, with their own look. */
  const design = async () => {
    await ensureWelcomeDeck();
    await saveLoop({ designed: true });
    nav(`/lineups/${WELCOME_ID}/slides`);
  };

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader
        back
        title="Welcome loop"
        subtitle="Welcome & announcement slides that play by themselves before the service"
        actions={
          <button className="btn-primary h-10 px-3" disabled={!visible} onClick={() => openFullPage(nav, '/announcements/play', 'psalter-announcements')}>
            <Play size={17} /> Play
          </button>
        }
      />
      <div className="px-4 md:px-8 space-y-6">
        <Tip id="announcements" title="How the welcome loop works">
          Make your slides here. Before the service, <b>Present</b>, <b>Lead</b> and every projector screen play them by themselves, with a countdown
          near the start time. At the lineup's start time they switch to the first slide (<b>Auto-start</b>, in the lineup). You can also tap <b>Play</b> here. Service time without a lineup date comes from your <Link to="/church" className="underline font-semibold">Church profile</Link>.
        </Tip>

        {!profile.name && (
          <Link to="/church" className="card p-4 flex items-center gap-3 border-accent/40">
            <div className="h-10 w-10 icon-tile shrink-0"><Church size={19} /></div>
            <div className="flex-1 text-sm"><b>Add your church name & logo</b><div className="text-muted">They show on the welcome slide and every announcement.</div></div>
            <ChevronRight size={18} className="text-muted" />
          </Link>
        )}

        <section className="card divide-y divide-line/50 overflow-hidden">
          <Row title="Seconds per slide">
            <Segmented size="sm" value={String(loop.seconds)} options={['5', '8', '12', '20'].map((v) => ({ value: v, label: `${v}s` }))} onChange={(v) => void saveLoop({ seconds: +v })} />
          </Row>
          <Row title="Start with the welcome slide" sub="Your church logo, name and welcome message">
            <Toggle label="Welcome slide" checked={loop.showWelcome} onChange={(v) => void saveLoop({ showWelcome: v })} />
          </Row>
          <Row title="“Service starts in…” countdown" sub={nextSub(schedule)}>
            <Toggle label="Countdown" checked={loop.showCountdown} onChange={(v) => void saveLoop({ showCountdown: v })} />
          </Row>
        </section>

        <section className="card p-4 space-y-3" aria-label="Designed slides">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 icon-tile shrink-0"><Presentation size={19} /></div>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold">Design like PowerPoint</h2>
              <p className="text-sm text-muted">Backgrounds, fonts, colours, pictures, moving loops and transitions, in the same slide editor as your lineups. It has its own look, so your song slides don't change.</p>
            </div>
          </div>
          {loop.designed && designed.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {designed.map((d) => <div key={d.id} className="rounded-lg overflow-hidden"><SlideView slide={d.deck} style={d.style} /></div>)}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary" onClick={() => void design()}><Pencil size={16} /> {loop.designed ? 'Edit the designed slides' : 'Design the welcome slides'}</button>
            {loop.designed && (
              <label className="flex items-center gap-2 text-sm ml-auto">
                Play the designed slides
                <Toggle label="Play the designed slides" checked={!!loop.designed} onChange={(v) => void saveLoop({ designed: v })} />
              </label>
            )}
          </div>
          {!loop.designed && <p className="text-xs text-muted">Your slides below are copied in to start with, pictures too.</p>}
        </section>

        <section className={`space-y-3 ${loop.designed ? 'opacity-60' : ''}`}>
          {loop.designed && <p className="text-sm text-muted px-1">The designed slides play instead of these. Turn off <b>Play the designed slides</b> to use these again.</p>}
          <div className="flex items-center justify-between px-1">
            <h2 className="section-title">Simple slides ({announcements.length})</h2>
            <button className="btn-soft h-9 px-3 text-sm" onClick={() => setEditing({ id: newId(), title: '', body: '', layout: 'cover' })}>
              <Plus size={16} /> New slide
            </button>
          </div>

          {announcements.length === 0 && (
            <div className="card p-5 text-center space-y-3">
              <p className="text-muted text-sm">No slides yet. Start with these examples and change them, or make your own.</p>
              <button className="btn-primary" onClick={() => update(STARTERS.map((s) => ({ ...s, id: newId() })))}>
                <Plus size={16} /> Add 3 example slides
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            {announcements.map((a, i) => (
              <div key={a.id} className={`card p-2 space-y-2 ${a.hidden ? 'opacity-50' : ''}`}>
                <button className="block w-full" onClick={() => setEditing(a)} aria-label={`Edit ${a.title || 'slide'}`}>
                  <AnnouncementSlide item={a} church={profile} className="rounded-xl" />
                </button>
                <div className="flex items-center gap-1">
                  <span className="text-sm font-medium truncate flex-1 px-1">{i + 1}. {a.title || 'Untitled'}</span>
                  <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label="Edit" onClick={() => setEditing(a)}><Pencil size={16} /><span className="text-[0.625rem] font-medium leading-none">Edit</span></button>
                  <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label={a.hidden ? 'Show in loop' : 'Skip in loop'} title={a.hidden ? 'Skipped. Tap to show' : 'Showing. Tap to skip'} onClick={() => update(announcements.map((x) => (x.id === a.id ? { ...x, hidden: !x.hidden } : x)))}>
                    {a.hidden ? <EyeOff size={16} /> : <Eye size={16} />}<span className="text-[0.625rem] font-medium leading-none">{a.hidden ? 'Skipped' : 'Showing'}</span>
                  </button>
                  <button className="icon-btn h-9 w-9" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                  <button className="icon-btn h-9 w-9" aria-label="Move down" disabled={i === announcements.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {editing && (
        <SlideEditor
          initial={editing}
          isNew={!announcements.some((a) => a.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(a) => {
            update(announcements.some((x) => x.id === a.id) ? announcements.map((x) => (x.id === a.id ? a : x)) : [...announcements, a]);
            setEditing(null);
          }}
          onDelete={() => {
            update(announcements.filter((x) => x.id !== editing.id));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="flex-1 min-w-0">
        <div className="font-medium">{title}</div>
        {sub && <div className="text-sm text-muted">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function SlideEditor({ initial, isNew, onClose, onSave, onDelete }: {
  initial: Announcement; isNew: boolean; onClose: () => void; onSave: (a: Announcement) => void; onDelete: () => void;
}) {
  const profile = useChurch((s) => s.profile);
  const [a, setA] = useState(initial);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    setErr('');
    try {
      setA((x) => ({ ...x, image: undefined }));
      const image = await shrinkImage(f, 1600, 'jpeg');
      setA((x) => ({ ...x, image }));
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  };
  useBackCloses(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-surface w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 space-y-4 safe-bottom" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit slide">
        <div className="flex items-center">
          <h2 className="font-semibold text-lg flex-1">{isNew ? 'New slide' : 'Edit slide'}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <AnnouncementSlide item={a} church={profile} className="rounded-xl" />
        <input className="input" placeholder="Title, e.g. Youth Camp" value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} autoFocus={isNew} />
        <textarea className="input min-h-[90px] py-2" placeholder={'Details, e.g.\nApril 12–14 · Sign up at the lobby'} value={a.body} onChange={(e) => setA({ ...a, body: e.target.value })} />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-soft" onClick={() => file.current?.click()}><ImagePlus size={16} /> {a.image ? 'Change picture' : 'Add picture'}</button>
          {a.image && (
            <>
              <Segmented size="sm" value={a.layout} options={[{ value: 'cover', label: 'Full' }, { value: 'side', label: 'Beside text' }]} onChange={(layout) => setA({ ...a, layout })} />
              <button className="icon-btn" aria-label="Remove picture" onClick={() => setA({ ...a, image: undefined })}><Trash2 size={17} /></button>
            </>
          )}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {err && <p className="text-sm text-praise">{err}</p>}
        <div className="flex gap-2 pt-1">
          {!isNew && <button className="btn-soft text-praise" onClick={onDelete}><Trash2 size={16} /> Delete</button>}
          <div className="flex-1" />
          <button className="btn-soft" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!a.title.trim() && !a.image} onClick={() => onSave({ ...a, title: a.title.trim() })}>Save</button>
        </div>
      </div>
    </div>
  );
}


/** Full-screen loop for the projector: changes slide every N seconds, with an optional countdown. */
export function AnnouncementLoop() {
  const { announcements, loop, profile, loaded } = useChurch();
  const nav = useNavigate();
  const slides = useLoopSlides();
  const schedule = useSchedule();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [chrome, setChrome] = useState(true);
  const n = slides.length;

  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), loop.seconds * 1000);
    return () => clearTimeout(t);
  }, [i, paused, n, loop.seconds]);
  useEffect(() => {
    if (!chrome) return;
    const t = setTimeout(() => setChrome(false), 3000);
    return () => clearTimeout(t);
  }, [chrome]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) setI((x) => (x + 1) % Math.max(1, n));
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) setI((x) => (x - 1 + n) % Math.max(1, n));
      else if (e.key.toLowerCase() === 'f') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => undefined);
      else if (e.key.toLowerCase() === 'p') setPaused((p) => !p);
      else if (e.key === 'Escape' && !document.fullscreenElement) closeFullPage(nav, '/announcements');
      setChrome(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n, nav]);

  useFullScreen(true, false);


  if (loaded && !n) {
    return (
      <div className="min-h-screen grid place-items-center bg-black text-white text-center p-6">
        <div className="space-y-3">
          <p>No announcement slides to show yet.</p>
          <Link to="/announcements" className="btn-primary">Make slides</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black grid place-items-center overflow-hidden cursor-none" style={chrome ? { cursor: 'default' } : undefined} onMouseMove={() => setChrome(true)} onClick={() => setChrome(true)}>
      <div className="h-full w-full">
        {n > 0 && <WelcomeLoop fill slides={slides} church={profile} seconds={loop.seconds} index={Math.min(i, n - 1)} schedule={loop.showCountdown ? schedule : null} />}
      </div>

      <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-2xl bg-black/70 text-white px-2 py-1.5 transition-opacity ${chrome ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <button className="h-10 w-10 grid place-items-center rounded-xl hover:bg-white/10" aria-label="Previous" onClick={() => setI((x) => (x - 1 + n) % n)}><ChevronLeft size={20} /></button>
        <button className="h-10 w-10 grid place-items-center rounded-xl hover:bg-white/10" aria-label={paused ? 'Play' : 'Pause'} onClick={() => setPaused((p) => !p)}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>
        <span className="text-sm tabular-nums px-2">{i + 1} / {n}</span>
        <button className="h-10 w-10 grid place-items-center rounded-xl hover:bg-white/10" aria-label="Next" onClick={() => setI((x) => (x + 1) % n)}><ChevronRight size={20} /></button>
        <button className="h-10 w-10 grid place-items-center rounded-xl hover:bg-white/10" aria-label="Full screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => undefined)}><Maximize size={18} /></button>
        <button className="h-10 w-10 grid place-items-center rounded-xl hover:bg-white/10" aria-label="Close" onClick={(e) => { e.stopPropagation(); closeFullPage(nav, '/announcements'); }}><X size={18} /></button>
      </div>
    </div>
  );
}

/** "Next: Sunday Morning Service, Sunday 9:00 AM" (from the church's week of services). */
function nextSub(p: Parameters<typeof nextService>[0]): string {
  const n = nextService(p);
  if (!n) return 'Set your services in Church profile, or give a lineup a date and time';
  return `Counts down to the next service: ${n.name ? `${n.name}, ` : ''}${DAY_NAMES[n.at.getDay()]} ${n.at.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${n.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
