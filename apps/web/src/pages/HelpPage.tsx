import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, Smartphone, Music, ListMusic, Presentation, Radio, AudioWaveform, Share2, PenLine, WifiOff, Keyboard,
  ChevronDown, Sparkles, Lightbulb, BookOpen, FileText, Megaphone, FileUp, Pencil, Tv, CalendarClock, ArrowRight,
} from 'lucide-react';
import { PageHeader } from '../components/ui';
import { useSettings } from '../lib/settings';

interface Topic {
  id: string;
  icon: ReactNode;
  title: string;
  summary: string;
  steps: ReactNode[];
  link?: { to: string; label: string };
  keywords: string;
}

const TOPICS: Topic[] = [
  {
    id: 'lineups',
    icon: <CalendarClock size={20} />,
    title: 'Lineups, history & auto-start',
    summary: 'Today, Coming up and Past; reuse last week; start by itself.',
    keywords: 'lineup service sunday youth date history past next week copy auto start time praise worship',
    link: { to: '/lineups', label: 'Open Lineups' },
    steps: [
      <>Tap <b>New lineup</b>: pick the service (Sunday Service, Youth…), an optional title or theme, and the date and time.</>,
      <>Add songs with <b>+ Praise song</b>, <b>+ Worship song</b> or <b>+ Other item</b>. Each goes into its place, and you can drag ⋮⋮ to reorder.</>,
      <>Lineups are grouped into <b>Today</b>, <b>Coming up</b> and <b>Past</b>. Past lineups are your history and can be searched.</>,
      <><b>Next week</b> copies a lineup with the same songs, one week later.</>,
      <><b>Auto-start at service time</b>: screens show the welcome loop, then the first slide at the start time, and stay there.</>,
    ],
  },
  {
    id: 'ppt',
    icon: <Presentation size={20} />,
    title: "Songs from the pastor's PowerPoint",
    summary: 'Split a .pptx into songs, name the parts, make the lineup.',
    keywords: 'powerpoint pptx ppt import slides pastor split song title verse chorus',
    link: { to: '/library/import/ppt', label: 'Open PowerPoint import' },
    steps: [
      <>Go to <b>Library → From files → From the pastor's PowerPoint</b> and pick the .pptx file.</>,
      <>Check <b>New song starts here</b> on each song's first slide and type its title. Title slides are guessed for you.</>,
      <>Optional: tap <b>Verse</b>, <b>Chorus</b>… on slides, or <b>Continues ↑</b> when a slide continues the one before it. Numbering is automatic.</>,
      <>Choose Praise or Worship, then save. Tick <b>Also make a lineup</b> to get the service order too.</>,
    ],
  },
  {
    id: 'connect',
    icon: <Tv size={20} />,
    title: 'Projector, TranScreen, OBS & no internet',
    summary: 'Which way to connect, and simple steps for each.',
    keywords: 'projector transcreen mirror cast obs livestream hotspot offline hub cable hdmi presenter monitor clean mode camera',
    link: { to: '/help/connect', label: 'Open How to connect' },
    steps: [
      <>Answer 3 quick questions and Psalter tells you the best way.</>,
      <>Covers cable, <b>Presenter view</b> (like PowerPoint), TranScreen, Chromecast and Smart TVs, OBS, phones with no internet, and phones without a working camera.</>,
    ],
  },
  {
    id: 'install',
    icon: <Smartphone size={20} />,
    title: 'Install Psalter on your phone',
    summary: 'Get an app icon and use it offline.',
    keywords: 'install home screen app download offline android iphone',
    steps: [
      <><b>Android (Chrome):</b> open Psalter, tap the <b>⋮</b> menu, then <b>Install app</b>.</>,
      <><b>iPhone (Safari):</b> tap <b>Share</b> (□↑), then <b>Add to Home Screen</b>.</>,
      <><b>Laptop (Chrome / Edge):</b> click the install icon in the address bar.</>,
      <>Open it once while online. After that, songs, lineups and tools work <b>without internet</b>.</>,
    ],
  },
  {
    id: 'songs',
    icon: <Music size={20} />,
    title: 'Find and play a song',
    summary: 'Search, transpose, chords or lyrics, auto-scroll.',
    keywords: 'search lyrics transpose key capo chords nashville auto scroll font size chord diagram',
    link: { to: '/library', label: 'Open Library' },
    steps: [
      <>In <b>Library</b>, search by <b>title, artist or any line of the lyrics</b>, e.g. “wretch like me”.</>,
      <>Use <b>− key +</b> at the bottom to transpose, or tap the key and choose any key from the list. In a lineup or while leading, tap the key to change only that song, the whole lineup, all lineups, or the songs you tick.</>,
      <>Switch between <b>Chords</b>, <b>1·4·5</b> (Nashville numbers) and <b>Lyrics</b> only.</>,
      <><b>Tap any chord</b> to see how to play it on guitar or piano.</>,
      <>Press <b>▶</b> to auto-scroll at the song's tempo. Use <b>A− A+</b> for text size.</>,
      <>The pills at the bottom (<b>V1 C V2 B</b>) jump straight to a section.</>,
    ],
  },
  {
    id: 'import-files',
    icon: <FileUp size={20} />,
    title: 'Add songs from a PDF, Word file or photo',
    summary: 'Turn your song sheets into songs, with chords, in one go.',
    keywords: 'import pdf word docx photo picture camera scan song sheet google docs paste bulk many duplicate chords version',
    link: { to: '/library/import', label: 'Add songs from files' },
    steps: [
      <>In <b>Library</b>, tap the <b>file</b> button (next to Add song). Choose one or many <b>PDF, Word (.docx), photo or text</b> files.</>,
      <>Psalter finds each song (titles in <b>CAPITALS</b>), lines up the chords and labels like <b>Chorus:</b> or <b>Verse 2:</b>, and skips dates like “MONDAY”.</>,
      <><b>Same words + same chords</b> as a song you have: skipped. <b>Same words, different chords or key</b>: added as another chord version.</>,
      <><b>Praise or worship</b> is sorted for you: folders named like <b>“Fast Song”</b> / <b>“Slow Song”</b> decide it; otherwise Psalter guesses from the words and learns from the songs you already sorted. Songs it isn’t sure about are marked for you to check.</>,
      <>Google Drive folder? On drive.google.com, right-click it › <b>Download</b>, then add the <b>.zip</b>: every doc and its folder come in at once.</>,
      <>Check the list: fix a title, open <b>Preview</b>, or <b>Fix words or chords</b>. If one song was cut in two, tap <b>Join with song above</b>.</>,
      <>From Google Docs, use <b>File › Download › PDF</b>. PDFs line up chords most exactly; photos are a best guess.</>,
      <>Everything is read <b>on your device</b>. PDF, Word and text work offline; photos need internet the first time only.</>,
    ],
  },
  {
    id: 'edit-song',
    icon: <Pencil size={20} />,
    title: 'Type or paste one song',
    summary: 'Chords above the words, tap to label parts.',
    keywords: 'add song edit paste auto format verse chorus bridge label section title key',
    link: { to: '/song/new/edit', label: 'Add a song' },
    steps: [
      <>Tap <b>Add song</b>. Use <b>Paste & auto-format</b> for a copied sheet: it fills in the title and key and keeps you in the editor.</>,
      <>Write chords on the line <b>above</b> the words.</>,
      <>To label a part, put the cursor on its first line (or highlight its lines) and tap <b>V1, Chorus, Bridge, Outro…</b> in the <b>Mark part</b> bar.</>,
      <>Or type <b>verse 2</b> or <b>chorus</b> on its own line and press <b>Enter</b>: it becomes a label. Start typing “ch” and Psalter suggests <b>Chorus</b>.</>,
      <>Watch the yellow suggestions: “use this as the title”, “remove extra blank lines”, “set the key”, and “label as Chorus” when lines come back later in the song.</>,
    ],
  },
  {
    id: 'lineups',
    icon: <ListMusic size={20} />,
    title: 'Plan a lineup (3 praise + 1 worship)',
    summary: 'Build Sunday’s songs in order, with keys and notes.',
    keywords: 'lineup set list folder sunday order drag reorder key transition flow schedule',
    link: { to: '/lineups', label: 'Open Lineups' },
    steps: [
      <>Go to <b>Lineups → New lineup</b>. Give it a name and (optionally) a date and time.</>,
      <>Tap the <b>Praise 1, 2, 3</b> and <b>Worship</b> slots, or <b>Add song</b> for any order.</>,
      <><b>Hold and drag ⋮⋮</b> to reorder. Set each song’s key with <b>− +</b>, and turn chords on/off with the guitar button.</>,
      <>An <span className="text-praise font-semibold">amber</span> or <span className="text-danger font-semibold">red</span> line between songs warns about a big key or tempo jump, and suggests a better key or a bridge chord.</>,
      <>Tap <b>Add transition note</b> for things like “Hold G pad, drums build in”.</>,
      <>Add <b>Service items</b> (Welcome, Offering, Sermon…) to plan the whole service.</>,
    ],
  },
  {
    id: 'library-start',
    icon: <BookOpen size={20} />,
    title: 'Fill your song library',
    summary: 'Psalter starts empty: add your songs, or get the free hymns.',
    keywords: 'empty library add song hymns free pack public domain remove import friend',
    link: { to: '/library', label: 'Open Library' },
    steps: [
      <>Psalter starts <b>empty</b> so it holds only what your church sings. Tap <b>Add song</b> and paste the lyrics (chords above the words are fine).</>,
      <>Want classics? Tap <b>Get the free hymns</b>: 330 public-domain hymns with chords and piano play-along. Optional.</>,
      <>Remove the hymns any time in <b>Settings → Song library</b>. Your own songs stay.</>,
      <>Got songs from a teammate? <b>Library → ⬇ Import</b> and scan their QR or open their file.</>,
    ],
  },
  {
    id: 'slide-pages',
    icon: <FileText size={20} />,
    title: 'Reusable slide pages (prayer list, offering…)',
    summary: 'Type a list once, use it in every lineup, edit it in one place.',
    keywords: 'prayer list offering vision birthdays benediction reuse page slides service item edit update welcome loop slide new section event name heading',
    link: { to: '/slides', label: 'Open My slide pages' },
    steps: [
      <>Go to <b>Lineups → My slide pages → New page</b> (or start from <b>Prayer list</b>, <b>Offering</b>…).</>,
      <>Type <b>one item per line</b>. Choose <b>lines per slide</b>: long lists continue on the next slide automatically.</>,
      <>In a lineup, tap <b>Service item → My slide pages</b> and pick it. No retyping.</>,
      <>Edit the page later and <b>every lineup that uses it updates</b>. Tap <b>Edit page</b> right from the lineup.</>,
      <>Typed a one-off item in a lineup? Tap its line count, then <b>Save as reusable page</b>.</>,
      <>Want a <b>Welcome loop slide</b> in a lineup? Tap <b>Other item → Welcome loop slides</b> and pick one (or <b>Add all</b>). It keeps its look and picture.</>,
      <>In <b>Edit slides</b>, tap <b>New Slide → New section…</b> and type a name (Prayer List, an event…). It gets its own heading in the slide list, apart from the songs. Welcome loop slides can be picked there too.</>,
    ],
  },
  {
    id: 'church',
    icon: <Megaphone size={20} />,
    title: 'Church profile & welcome loop',
    summary: 'Your name and logo on slides; welcome and announcement slides before service.',
    keywords: 'church profile logo name colour ccli announcements loop countdown welcome before service projector schedule monday sunday week midweek prayer meeting time',
    link: { to: '/announcements', label: 'Open Announcements' },
    steps: [
      <>In <b>Settings → Church profile</b>, add your church name, logo and colour, and your <b>service schedule, Monday to Sunday</b> (several services a day, each with a name, like “Sunday Morning Service”).</>,
      <>They appear on the welcome slide, announcements, printed chord sheets and the livestream “Now singing” card.</>,
      <>In <b>Welcome loop</b> (Lineups → Welcome loop), add slides: text, a picture, or both.</>,
      <>Before the service, Present, Lead and every projector screen show the loop. Psalter checks today's date and the time and shows <b>“Sunday Morning Service starts in 04:32”</b> for the next service, also on designed slides and when you start the loop yourself. Opened from a lineup, it counts to that lineup's date and time; from the Welcome loop page, to whichever service or lineup comes first.</>,
      <>With <b>Auto-start at service time</b> on (in the lineup), the screens switch to the first slide at the start time by themselves. Off: the lead taps <b>Start service</b>.</>,
    ],
  },
  {
    id: 'slides',
    icon: <Presentation size={20} />,
    title: 'Make slides & PowerPoint',
    summary: 'Turn a lineup into slides in seconds.',
    keywords: 'ppt powerpoint slides background font present projector edit split highlight bold superscript subscript justify copy paste text box shapes picture frame image strikethrough bullets numbering crop resize icons praying hands cross border outline fill gradient shadow glow reflection soft edges rotate turn flip lock arrange bring forward send backward quick styles text direction vertical right click heading subheading',
    steps: [
      <>Open a lineup, then <b>More → Edit slides / download PowerPoint</b>.</>,
      <><b>Design</b> tab: pick a background (or upload your own photo), font, size and colours.</>,
      <><b>Edit text</b> tab: change words on any slide. Put the cursor where you want to cut, then tap <b>✂</b> to split. You can also merge, add, move or delete slides, or make one slide’s text bigger.</>,
      <>A <span className="text-amber-500 font-semibold">yellow dot</span> means too much text. Tap <b>Auto-fit</b>.</>,
      <><b>Highlight words</b> (or whole lines) in the heading, the words or a text box: size, bold, font, colour, alignment, justify and <b>x² / x₂</b> (small raised or lowered numbers) change only what you highlighted. <b>Ctrl+C / Ctrl+V</b> copies words with their look; with nothing highlighted in a text box, <b>Ctrl+C</b> then <b>Ctrl+V</b> makes a copy of the whole box.</>,
      <>With only the cursor in a word, Bold, size or colour change that word; between words, the words you type next. Press <b>Esc</b> in a box to change all of it. There are also strikethrough, highlight colour, bullets and numbering.</>,
      <><b>Insert → Shapes</b> has over 400 (lines, arrows, stars, banners, callouts, crosses, frames…) and <b>Icons</b> over 1,500, with church and sermon ones first (praying hands, kneeling, cross, Bible, communion, “silence your phone”). Search by name. Pick one, then <b>Shape Format</b> changes its colour.</>,
      <><b>Shape Format</b> works on shapes, pictures, icons and text boxes: <b>Quick Styles</b>, <b>Fill</b> (colours, gradient, see-through), <b>Outline</b> (border colour, weight, dashes, arrows), <b>Effects</b> (shadow, glow, soft edges, reflection), <b>Arrange</b> (bring forward, send backward, align, rotate, flip, lock) and, for text boxes, <b>Text Direction</b> and rounded corners.</>,
      <>Drag the round dots to size, the <b>↻</b> handle to turn (Shift: steps of 15°). A <b>picture keeps its shape</b> when you size it; <b>Crop</b> trims its edges instead (black handles, Esc when done). Double-click a frame to put a picture in. A <b>Blank</b> slide has <b>Click to add text</b>.</>,
      <><b>Right-click</b> (or press and hold) on the slide for a menu like PowerPoint's, with a small bar for bold, size, colour and alignment. Tapping an empty part of the slide leaves the words.</>,
      <><b>Insert → Text Box</b> makes a <b>Heading</b>, <b>Subheading</b> or <b>Text</b>; <b>Home → Styles</b> turns lines into one of those. <b>Ctrl+V</b> on the slide puts words or a picture copied from another program in a new text box or picture.</>,
      <>Tap <b>PowerPoint</b> to download a .pptx, or <b>Present</b> to show it straight from Psalter.</>,
      <>When presenting from a laptop: <b>← →</b> or a clicker changes slides, <b>B</b> blacks the screen, <b>F</b> goes full screen. <b>More → Presenter view</b> shows your controls on the laptop and only slides on the projector, like PowerPoint.</>,
    ],
  },
  {
    id: 'live',
    icon: <Radio size={20} />,
    title: 'Lead: everyone follows one leader',
    summary: 'The leader moves the song; every phone and screen follows.',
    keywords: 'live sync leader follow musicians audience stage monitor chords only hide lyrics code qr cue chorus timer',
    steps: [
      <>Leader: open a lineup and tap <b>Lead live</b>. A <b>4-digit code</b> and QR code appear.</>,
      <>Everyone else: <b>Lead → Join</b> and enter the code (or scan the QR), then choose a screen type: <b>Musician</b> (chords), <b>Congregation</b> (lyrics), <b>Stage monitor</b> or <b>Screen/projector</b>.</>,
      <>Sharing a joined phone's screen to the projector? Tap <b>Slides only</b>: the slide fills the whole screen, and the Android app hides the time, battery and bottom bar. Press <b>back twice</b> to close it, or press and hold for an Exit button.</>,
      <><b>Projector window (computer):</b> while leading or joined, click <b>Projector</b>. A separate window shows only the slides and follows the leader, so you can pick that window in Zoom, OBS or any screen share. With a 2nd monitor it opens full screen there. Keys in either window: <b>&lt;</b> back, <b>&gt;</b> next, <b>B</b> black screen. In the projector window: <b>F</b> full screen, <b>Esc</b> closes it. Don't minimize it while sharing.</>,
      <>The leader taps a section (Verse, Chorus…) and every screen jumps there.</>,
      <>At the top while leading: <b>Repeat</b> and every part of the song. One tap moves everyone there and shows “↺ REPEAT CHORUS” or “↺ BACK TO VERSE 1” on every phone and the stage screen at once (not on the projector). Blue messages go to everyone, the others only to the band.</>,
      <><b>The Message:</b> a lineup has its own section for the pastor: topic, points and Bible verses (type <b>John 3:16</b> and the words come in). Add it in the lineup, or in the slide editor with <b>New slide</b>.</>,
      <><b>Sermon notes:</b> tap <b>Paste sermon notes</b> and paste the pastor's notes (TITLE, POINT 1, POINT 1 VERSE, *1 Hari 18:21*). Psalter makes the slides; check them, fix any, then add. A helper can do it from the pastor's remote too.</>,
      <><b>Two leaders:</b> <b>Connect → The pastor leads the message</b>. The pastor&apos;s phone moves only the Message and can add a verse while preaching; you keep the songs. With internet it works from anywhere, on any Wi-Fi or mobile data.</>,
      <><b>− +</b> beside the slide makes your own preview smaller or bigger. At the bottom, every song of the lineup is one tap away.</>,
      <><b>Wrap up</b> (yellow) and <b>Transition</b> (red) are silent cues for the band.</>,
      <>Musicians can tap <b>Following leader</b> to scroll on their own, and tap again to follow.</>,
      <>Musicians can tap <b>Chords only</b> to hide the lyrics: each part (Verse, Chorus…) shows just its chords, one row per line. Tap again for the lyrics. The phone remembers your choice.</>,
      <>No internet? Phones can still connect over the hotspot: <b>Connect → Add a phone</b> (QR pairing), or use the <b>church laptop hub</b>. See <b>How to connect</b>.</>,
    ],
    link: { to: '/help/connect', label: 'How to connect (all ways)' },
  },
  {
    id: 'studio',
    icon: <AudioWaveform size={20} />,
    title: 'Studio: tuner, metronome, pads',
    summary: 'Everything the band needs before and during worship.',
    keywords: 'tuner guitar bass ukulele violin drums metronome bpm tap tempo pads pitch pipe',
    link: { to: '/studio', label: 'Open Studio' },
    steps: [
      <><b>Tuner</b> starts listening right away. Just pluck a string. It finds the string by itself and lights it up. When the circle turns green, the string gets a ✓.</>,
      <>Tap a peg to <b>lock</b> onto one string and hear its note. Tap <b>Auto</b> to go back.</>,
      <><b>Metronome</b>: set BPM, or tap <b>Tap tempo</b> along with the song.</>,
      <><b>Pads</b>: a soft background sound in any key for prayer and transitions. It keeps playing while you browse songs.</>,
      <><b>Pitch pipe</b>: plays a starting note for singing without instruments.</>,
    ],
  },
  {
    id: 'share',
    icon: <Share2 size={20} />,
    title: 'Share with your team (no internet needed)',
    summary: 'QR codes and files carry songs and lineups phone to phone.',
    keywords: 'share qr code file bluetooth messenger team import offline',
    steps: [
      <>In a lineup, tap <b>⋯ → Share with the team</b>. In a song, tap <b>⋯ → Share this song</b>.</>,
      <>Teammates <b>scan the QR</b> with their phone camera to import the songs, keys, order and notes.</>,
      <>Big lineups can be shared as a <b>.psalterset file</b> through Messenger, Bluetooth or email.</>,
      <>Personal songs travel inside the share, so teammates get them too.</>,
      <>To send your own saved songs: <b>Library → share icon</b> (top right). Filter by Praise, Worship or a tag, tick the songs to send, or tap <b>Select all</b>. This works phone to phone, computer to computer, and between the two.</>,
      <>To receive: scan the QR with the phone camera, or tap <b>Library → Receive</b> and choose the file they sent you. You can tick only the songs you want.</>,
    ],
  },
  {
    id: 'own',
    icon: <PenLine size={20} />,
    title: 'Add or edit your own songs',
    summary: 'Type it like a chord sheet: chords above the words.',
    keywords: 'add song edit chords above tap chords paste import format copyright',
    link: { to: '/song/new/edit', label: 'Add a song' },
    steps: [
      <>Tap <b>Add song</b> in the Library, or <b>⋯ → Edit</b> on any song (the original stays unchanged and your copy goes to <b>My Songs</b>).</>,
      <><b>Chords above</b>: type the chord line above the words, like a normal chord sheet.</>,
      <><b>Tap chords</b>: tap any word and pick its chord from the song’s key.</>,
      <><b>Paste & auto-format</b> cleans up lyrics copied from websites.</>,
      <>Start sections with <b>[Verse 1]</b>, <b>[Chorus]</b> or <b>[Bridge]</b>. <b>Copy chords to other verses</b> saves typing.</>,
      <>Songs you add stay on your device. Please make sure your church has a licence (e.g. CCLI) for copyrighted songs.</>,
    ],
  },
  {
    id: 'offline',
    icon: <WifiOff size={20} />,
    title: 'Offline & privacy',
    summary: 'No account. Your data stays on your device.',
    keywords: 'offline privacy account data backup storage',
    steps: [
      <>There is <b>no login</b>. Your songs, lineups, favorites and settings live on this device.</>,
      <>Everything except song requests, YouTube and the Bible download works without internet. Lead works offline over the hotspot too.</>,
      <>Use sharing (QR or file) to copy your lineups to another phone.</>,
    ],
  },
];

const SHORTCUTS: [string, string][] = [
  ['→ / ↓ / Page Down', 'Next section or slide (foot pedals too)'],
  ['← / ↑ / Page Up', 'Previous section or slide'],
  ['Space', 'Start / pause auto-scroll'],
  ['B', 'Black screen (when presenting)'],
  ['F', 'Full screen (when presenting)'],
  ['Esc', 'Leave the presenter'],
];

export function HelpPage() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>('install');
  const setSettings = useSettings((s) => s.set);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? TOPICS.filter((x) => `${x.title} ${x.summary} ${x.keywords}`.toLowerCase().includes(t)) : TOPICS;
  }, [q]);

  return (
    <div className="max-w-3xl mx-auto pb-12">
      <PageHeader title="Help & Guide" subtitle="Everything you need, step by step" />
      <div className="px-4 md:px-8 space-y-5">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-11" placeholder="What do you want to do? e.g. transpose, slides, tuner" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        <Link to="/help/connect" className="card p-4 flex items-center gap-3 border-accent/40 hover:border-accent">
          <div className="h-11 w-11 icon-tile shrink-0"><Tv size={20} /></div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold">How to connect</div>
            <div className="text-sm text-muted">Projector, TranScreen, livestream, phones without internet</div>
          </div>
          <ArrowRight size={18} className="text-muted" />
        </Link>

        <div className="grid grid-cols-2 gap-2">
          <button className="card p-4 text-left hover:border-accent/50" onClick={() => setSettings({ onboarded: false })}>
            <Sparkles size={18} className="text-accent" />
            <div className="font-semibold mt-2">Replay the welcome tour</div>
            <div className="text-xs text-muted">A 1-minute introduction</div>
          </button>
          <button className="card p-4 text-left hover:border-accent/50" onClick={() => setSettings({ showTips: true, dismissedTips: [] })}>
            <Lightbulb size={18} className="text-accent" />
            <div className="font-semibold mt-2">Show all tips again</div>
            <div className="text-xs text-muted">Bring back hidden tips</div>
          </button>
        </div>

        <div className="space-y-2">
          {shown.map((t) => {
            const isOpen = open === t.id || !!q.trim();
            return (
              <section key={t.id} className={`card overflow-hidden transition ${isOpen ? 'border-accent/40' : ''}`}>
                <button className="w-full flex items-center gap-4 p-4 text-left" onClick={() => setOpen(isOpen && !q ? null : t.id)} aria-expanded={isOpen}>
                  <div className="h-11 w-11 icon-tile shrink-0">{t.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{t.title}</div>
                    <div className="text-sm text-muted">{t.summary}</div>
                  </div>
                  <ChevronDown size={20} className={`text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-4 pb-5 pl-[4.75rem] -mt-1">
                    <ol className="space-y-2.5">
                      {t.steps.map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm leading-relaxed">
                          <span className="h-6 w-6 shrink-0 rounded-full bg-raised text-xs font-bold grid place-items-center">{i + 1}</span>
                          <span className="pt-0.5">{s}</span>
                        </li>
                      ))}
                    </ol>
                    {t.link && <Link to={t.link.to} className="btn-soft h-9 text-sm mt-4">{t.link.label} →</Link>}
                  </div>
                )}
              </section>
            );
          })}
          {shown.length === 0 && <p className="text-muted text-center py-8">No guide matches “{q}”. Try another word.</p>}
        </div>

        <section className="card p-5">
          <h2 className="font-semibold flex items-center gap-2 mb-3"><Keyboard size={18} className="text-accent" /> Keyboard, clicker & foot pedal</h2>
          <div className="divide-y divide-line/50 text-sm">
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex items-center gap-4 py-2">
                <kbd className="min-w-[9rem] font-mono text-xs font-semibold px-2 py-1 rounded-md bg-raised border border-line text-center">{k}</kbd>
                <span className="text-muted">{d}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
