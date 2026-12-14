import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Wifi, WifiOff, Laptop, Tv, Cable, MonitorPlay, Radio, Cast, CameraOff, EyeOff, ChevronDown, HelpCircle, Smartphone,
} from 'lucide-react';
import { PageHeader } from '../components/ui';

interface Card {
  id: string;
  icon: ReactNode;
  title: string;
  what: string;
  when: string;
  steps: ReactNode[];
  note?: ReactNode;
}

const CARDS: Card[] = [
  {
    id: 'internet',
    icon: <Wifi size={20} />,
    title: 'Phones follow, with internet',
    what: 'Everyone sees the slides or chords on their own phone, following the lead.',
    when: 'There is mobile data or Wi-Fi with internet.',
    steps: [
      <>Lead: open a lineup and tap <b>Lead live</b>. A 4-digit code appears.</>,
      <>Others: open <b>Lead</b> (Live) in Psalter, type the code and pick their screen (Lyrics, Chords, Stage…).</>,
      <>Done. If the internet drops, Psalter keeps working with phones that are already joined.</>,
    ],
  },
  {
    id: 'offline',
    icon: <WifiOff size={20} />,
    title: 'Phones follow, no internet (QR pairing)',
    what: 'Phones connect straight to each other over the hotspot. Nothing to install.',
    when: 'No internet, just a hotspot, and only a few phones.',
    steps: [
      <>Turn on the lead's <b>hotspot</b>. Everyone joins it (mobile data can be off).</>,
      <>Lead: <b>Connect → Phones → Add a phone</b>. A QR appears.</>,
      <>The other phone: <b>Lead → Join without internet</b> → scan the lead's QR. It shows a reply QR.</>,
      <>Lead scans the reply QR. Connected.</>,
    ],
    note: (
      <>
        <b>Why two scans?</b> Phones can only talk if both know each other's address: the lead shows theirs, then the other phone shows
        its own back. <b>Anyone already connected</b> can add the next person (tap <b>Add a phone</b> on their screen), so the lead doesn't have to do everyone.
      </>
    ),
  },
  {
    id: 'nocamera',
    icon: <CameraOff size={20} />,
    title: 'Blurry or broken camera?',
    what: 'You can connect without scanning anything.',
    when: 'A phone can’t scan QR codes.',
    steps: [
      <>On the phone that shows a QR, tap <b>No camera? Use the code instead</b>. The code shows on screen: tap <b>Copy code</b>, or <b>Send it</b> by Quick Share, Bluetooth or a text message.</>,
      <>On the other phone, paste it in <b>Join without internet → Paste the code instead</b> (or, for the reply, the leader taps <b>Next: scan their reply → Paste the code instead</b>).</>,
      <>Weak camera? Tap <b>Full screen QR</b>: the QR fills the screen.</>,
      <>Or simply use the <b>church laptop hub</b> (below): phones just type an address, no scanning.</>,
      <>With internet, just type the 4-digit code. No camera needed.</>,
    ],
  },
  {
    id: 'hub',
    icon: <Laptop size={20} />,
    title: 'Many phones, no internet: church laptop hub',
    what: 'The laptop becomes the meeting point. Everyone scans ONE QR (or types the address) and they’re in.',
    when: 'No internet and many phones, or OBS on the laptop without internet.',
    steps: [
      <>One time: install the <b>Psalter Windows app</b> (the hub is built in). The first time, allow <b>Private networks</b> when Windows asks about the firewall.</>,
      <>Sunday: one phone turns on its <b>hotspot</b> (no data needed); the laptop and everyone join it.</>,
      <>On the laptop: <b>Lead</b> shows “This laptop is your hub” with an address like <b>192.168.1.46:8090</b>. Start leading a lineup to get the 4-digit code.</>,
      <>Phones open <b>Chrome</b>, type that address, tap <b>Lead</b>, type the code. Or scan the hub QR under <b>Connect → Phones &amp; tablets</b>.</>,
      <>The worship leader can move the slides from his phone: <b>Connect → A helper controls the slides</b> → he scans it.</>,
    ],
    note: <>No internet is needed, but everyone must be on the <b>same</b> hotspot or Wi-Fi. Without the Windows app (Mac/Linux): run the hub with Node.js and tick <b>This laptop runs Psalter Hub</b>.</>,
  },
  {
    id: 'presenter',
    icon: <MonitorPlay size={20} />,
    title: 'Presenter view (like PowerPoint)',
    what: 'Your laptop screen shows the controls, current and next slide. The projector and the livestream show only slides.',
    when: 'A laptop with a projector or second monitor (cable, or TranScreen sharing the 2nd screen).',
    steps: [
      <>Connect the projector or 2nd monitor. Press <b>Win + P → Extend</b>.</>,
      <>Open the lineup → <b>More → Presenter view</b>.</>,
      <><b>Room screen → Open on 2nd screen</b>. The slides go full screen there. Use the arrow keys or a clicker.</>,
      <>Livestream: <b>Open livestream window</b>, then in OBS add <b>Window Capture</b> of that window. Each output can be blacked out separately.</>,
    ],
  },
  {
    id: 'cable',
    icon: <Cable size={20} />,
    title: 'Projector by cable (the normal way)',
    what: 'Plug the laptop or phone into the projector with HDMI or VGA.',
    when: 'The projector has a cable. This is the most reliable option.',
    steps: [
      <><b>Laptop:</b> Win + P → <b>Extend</b> → use <b>Presenter view</b> (above). Or <b>Duplicate</b> and use <b>Present</b> in full screen.</>,
      <><b>Phone:</b> a USB-C or Lightning to HDMI adapter → <b>Present → More → Clean mode</b>, so only slides show.</>,
      <>Prefer PowerPoint? <b>Lineup → More → Edit slides / download PowerPoint</b>, then show it in PowerPoint.</>,
    ],
  },
  {
    id: 'transcreen',
    icon: <Tv size={20} />,
    title: 'TranScreen or screen mirroring',
    what: 'TranScreen copies a WHOLE screen. So make one screen show only the slides.',
    when: 'The projector box mirrors a phone or laptop (PIN code / same hotspot).',
    steps: [
      <><b>Best, laptop:</b> Win + P → <b>Extend</b> (a 2nd monitor or a cheap HDMI dummy plug). In Display settings make the 2nd screen the <b>main display</b>. TranScreen shares the main display, which shows only Psalter's slides. Your controls stay on the laptop screen.</>,
      <><b>Spare phone or tablet:</b> on it open <b>Lead → Use this device as a screen → Projector screen</b> (or scan the projector QR in <b>Connect → Projector or TV</b>). Then mirror that device with TranScreen. It shows only slides, never buttons.</>,
      <><b>Android 14+:</b> split screen. If TranScreen offers <b>“A single app”</b>, share only the slides window.</>,
      <><b>Only the lead’s phone:</b> <b>Clean mode</b> hides every button. Tap the right or left edge or swipe to move. Long-press to see controls for a moment.</>,
    ],
    note: <>Tip: turn on <b>Do Not Disturb</b> so messages don't pop up on the projector, and use Android <b>App pinning</b> on a spare phone.</>,
  },
  {
    id: 'cast',
    icon: <Cast size={20} />,
    title: 'Other ways: Chromecast, Smart TV, AirPlay, Miracast',
    what: 'Many TVs and boxes can show Psalter’s slides-only screen.',
    when: 'The TV or box supports one of these.',
    steps: [
      <><b>Smart TV / Android TV / Fire Stick with a browser:</b> open the projector link or scan its QR on the TV. Only slides.</>,
      <><b>Chromecast (Android or laptop Chrome):</b> ⋮ → <b>Cast → Cast tab</b> on the projector screen tab.</>,
      <><b>Miracast (Windows Win + K):</b> connect, choose <b>Extend</b>, then <b>Send slides to 2nd screen</b>.</>,
      <><b>AirPlay (iPhone/Mac):</b> iPhone mirrors everything, so use <b>Clean mode</b>. A Mac can use the TV as a separate display.</>,
    ],
  },
  {
    id: 'obs',
    icon: <Radio size={20} />,
    title: 'Livestream with OBS',
    what: 'OBS shows the lyrics over your camera and follows the slides by itself. Switch scenes freely.',
    when: 'You stream with OBS Studio.',
    steps: [
      <>Lead: <b>Connect → Livestream (OBS)</b>. Choose a look: Lyrics bar, Text only, Green screen or Full slides.</>,
      <><b>Copy link for OBS</b>. In OBS: Sources → <b>+</b> → <b>Browser</b> → paste. Width 1920, height 1080.</>,
      <>No internet? Run the <b>laptop hub</b> and tick <b>No internet: use the laptop hub link</b>. Or use <b>Presenter view → Open livestream window</b> with <b>Window Capture</b>.</>,
    ],
  },
  {
    id: 'clean',
    icon: <EyeOff size={20} />,
    title: 'Clean mode',
    what: 'Your whole screen becomes the slide: no buttons, nothing private.',
    when: 'You mirror or cable your own phone to the projector.',
    steps: [
      <>In <b>Present</b> or <b>Lead</b>: <b>More → Clean mode</b>.</>,
      <>Tap the right edge or swipe left for next. Tap the left edge or swipe right for back.</>,
      <>Long-press anywhere to show the controls for 3 seconds (Exit is there).</>,
      <>On a phone that <b>joined</b>: tap <b>Slides only</b>. Press back twice to close it, or press and hold for an Exit button.</>,
      <>Hold the phone sideways: the slide fills the whole screen. The Android app also hides the time, battery and bottom bar.</>,
    ],
  },
];

const QUESTIONS = [
  { id: 'net', q: 'Is there internet at church?', a: [['yes', 'Yes'], ['no', 'No, just a hotspot']] },
  { id: 'laptop', q: 'Is there a church laptop?', a: [['yes', 'Yes'], ['no', 'No']] },
  { id: 'proj', q: 'How does the projector get the picture?', a: [['cable', 'Cable (HDMI/VGA)'], ['mirror', 'TranScreen / mirroring'], ['none', 'No projector']] },
] as const;

type Answers = Partial<Record<(typeof QUESTIONS)[number]['id'], string>>;

function suggest(a: Answers): string[] {
  const out: string[] = [];
  if (a.proj === 'cable') out.push(a.laptop === 'yes' ? 'presenter' : 'cable');
  if (a.proj === 'mirror') out.push('transcreen');
  if (a.net === 'yes') out.push('internet');
  if (a.net === 'no') out.push(a.laptop === 'yes' ? 'hub' : 'offline');
  if (a.net === 'no' && a.laptop !== 'yes') out.push('nocamera');
  return out;
}

/** "How to connect": what each way is for, when to use it, and 3–4 steps. */
export function ConnectGuidePage() {
  const { hash } = useLocation();
  const [open, setOpen] = useState<string | null>(hash ? hash.slice(1) : null);
  const [answers, setAnswers] = useState<Answers>({});
  const picks = suggest(answers);
  const done = QUESTIONS.every((q) => answers[q.id]);

  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    setOpen(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [hash]);

  const show = (id: string) => {
    setOpen(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader back title="How to connect" subtitle="Phones, projector, TranScreen and livestream, in simple steps" />
      <div className="px-4 md:px-8 space-y-4">
        <section className="card p-4 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><HelpCircle size={18} className="text-accent" /> Which one should I use?</h2>
          {QUESTIONS.map((q) => (
            <div key={q.id}>
              <div className="text-sm mb-1.5">{q.q}</div>
              <div className="flex flex-wrap gap-2">
                {q.a.map(([v, label]) => (
                  <button key={v} className={`chip ${answers[q.id] === v ? 'chip-on' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [q.id]: v }))}>{label}</button>
                ))}
              </div>
            </div>
          ))}
          {picks.length > 0 && (
            <div className="rounded-xl bg-accent/10 p-3 text-sm space-y-1.5">
              <div className="font-semibold">{done ? 'Use these:' : 'So far:'}</div>
              {picks.map((id) => {
                const c = CARDS.find((x) => x.id === id)!;
                return (
                  <button key={id} className="flex items-center gap-2 text-left text-accent font-medium" onClick={() => show(id)}>
                    {c.icon} {c.title}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-2">
          {CARDS.map((c) => {
            const isOpen = open === c.id;
            return (
              <section key={c.id} id={c.id} className={`card scroll-mt-4 ${isOpen ? 'border-accent/50' : ''}`}>
                <button className="w-full p-4 flex items-start gap-3 text-left" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                  <span className="h-10 w-10 icon-tile shrink-0">{c.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className="font-semibold block">{c.title}</span>
                    <span className="text-sm text-muted block">{c.what}</span>
                  </span>
                  <ChevronDown size={18} className={`text-muted shrink-0 mt-1 transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 space-y-3">
                    <p className="text-sm"><b>Use it when:</b> {c.when}</p>
                    <ol className="space-y-2">
                      {c.steps.map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm">
                          <span className="step-dot shrink-0">{i + 1}</span>
                          <span className="pt-0.5">{s}</span>
                        </li>
                      ))}
                    </ol>
                    {c.note && <p className="text-sm text-muted rounded-xl bg-raised p-3">{c.note}</p>}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <section className="card p-4 text-sm space-y-2">
          <h2 className="font-semibold flex items-center gap-2"><Smartphone size={18} className="text-accent" /> Before Sunday: a 5-minute test</h2>
          <ol className="list-decimal pl-5 space-y-1 text-muted">
            <li>Turn mobile data off on the lead's phone and turn the hotspot on.</li>
            <li>Join 2 phones, one as <b>Lyrics</b> and one as <b>Projector screen</b>.</li>
            <li>Move a few slides, then lock and unlock the lead's phone.</li>
            <li>Set the lineup's start time 2 minutes ahead and watch the welcome loop switch to the first slide.</li>
          </ol>
          <Link to="/help" className="text-accent font-semibold">All help topics</Link>
        </section>
      </div>
    </div>
  );
}
