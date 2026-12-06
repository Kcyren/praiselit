import { Link } from 'react-router-dom';
import { WifiOff, UserX, ListMusic, Radio, Guitar, Presentation, ScrollText } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { LogoMark } from '../components/Logo';

export function AboutPage() {
  return (
    <div className="max-w-2xl mx-auto pb-12">
      <PageHeader back title="About Psalter" />
      <div className="px-4 md:px-8 space-y-8">
        <div className="card p-8 text-center">
          <div className="flex justify-center"><LogoMark size={72} /></div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mt-4">Psalter</h2>
          <p className="text-muted mt-1">Songs of worship, for the whole church.</p>
          <blockquote className="font-serif italic text-lg mt-6 leading-relaxed">
            “Speaking to one another in psalms, hymns, and spiritual songs; singing and making melody in your heart to the Lord.”
          </blockquote>
          <p className="text-sm text-muted mt-2">Ephesians 5:19 (WEB)</p>
        </div>

        <section className="space-y-3">
          <h3 className="font-serif text-xl font-semibold">Our purpose</h3>
          <p className="leading-relaxed text-ink/90">
            Psalter helps worship teams and congregations come before God together, with less time spent searching and
            more time spent worshipping. It holds praise and worship songs only, with lyrics and chords for musicians,
            clear slides for the congregation, and tools that keep the whole team in one flow.
          </p>
        </section>

        <div className="grid sm:grid-cols-2 gap-3">
          <Feature icon={<UserX size={20} />} title="No account needed" body="Open it and sing. Your songs, sets and settings stay on your device." />
          <Feature icon={<WifiOff size={20} />} title="Works offline" body="Install it to your home screen. It works in rural churches, camps and anywhere without signal." />
          <Feature icon={<ListMusic size={20} />} title="Lineups" body="Plan 3 praises and 1 worship (or any order), drag to arrange, and share with the team." />
          <Feature icon={<Presentation size={20} />} title="Slides in one tap" body="Turn a lineup into a presentation with your own backgrounds." />
          <Feature icon={<Radio size={20} />} title="Lead together" body="One leader moves the song and every musician's screen follows." />
          <Feature icon={<Guitar size={20} />} title="Musician tools" body="Transpose, capo help, chord diagrams, tuner, metronome and auto-scroll." />
        </div>

        <section className="card p-5 flex items-start gap-4">
          <ScrollText className="text-accent shrink-0 mt-0.5" size={22} />
          <div>
            <h3 className="font-semibold">Credits & copyright</h3>
            <p className="text-sm text-muted mt-1">Every song belongs to its songwriters and publishers. Read how Psalter honours their work.</p>
            <Link to="/credits" className="btn-soft h-9 text-sm mt-3">Read credits</Link>
          </div>
        </section>

        <p className="text-center text-sm text-muted">Version 0.1 · Made with love for the Church · Soli Deo Gloria</p>
      </div>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card p-4">
      <div className="h-9 w-9 icon-tile">{icon}</div>
      <div className="font-semibold mt-3">{title}</div>
      <p className="text-sm text-muted mt-1">{body}</p>
    </div>
  );
}
