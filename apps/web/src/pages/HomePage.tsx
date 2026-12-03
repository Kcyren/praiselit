import { Link } from 'react-router-dom';
import { Search, ListMusic, Radio, AudioWaveform, Heart, Clock, Sparkles, Settings, LifeBuoy, Download } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { useInstall } from '../lib/install';
import { Tip } from '../components/Tip';
import { parseChordPro } from '@psalter/core';
import { songOfTheDay, useLibrary } from '../lib/library';
import { useUserData } from '../lib/userdata';
import { SongRow, TypeBadge } from '../components/ui';
import { Logo } from '../components/Logo';
import { EmptyLibraryStart, HymnPackOffer } from '../components/HymnPack';
import { useChurch } from '../lib/church';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomePage() {
  const { songs, byId } = useLibrary();
  const { history, favorites } = useUserData();
  const installed = useInstall((s) => s.installed);
  const church = useChurch((s) => s.profile);
  const sotd = songOfTheDay(songs);
  const firstLines = sotd
    ? parseChordPro(sotd.body).sections[0]?.lines.filter((l) => l.kind === 'lyric').slice(0, 2).map((l) => (l as { text: string }).text)
    : [];
  const recent = history.map((h) => byId.get(h.songId)).filter(Boolean).slice(0, 5);
  const favs = [...favorites].map((id) => byId.get(id)).filter(Boolean).slice(0, 5);

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 pt-6 md:pt-10 pb-8 space-y-8">
      <div className="flex items-center justify-between md:hidden">
        <Logo />
        <div className="flex items-center">
          <Link to="/help" className="icon-btn" aria-label="Help and guide"><LifeBuoy size={22} /></Link>
          <ThemeToggle />
          <Link to="/settings" className="icon-btn" aria-label="Settings"><Settings size={22} /></Link>
        </div>
      </div>

      <div>
        <p className="text-muted">{greeting()}{church.name ? `, ${church.name}` : ''}</p>
        <h1 className="font-serif text-3xl md:text-4xl font-semibold mt-1">What will we sing today?</h1>
      </div>

      <Link to="/library" className="input flex items-center gap-3 text-muted hover:border-accent/50" aria-label="Search songs">
        <Search size={20} /> Search songs, artists or lyrics…
      </Link>

      {!installed && (
        <Link to="/install" className="card p-4 flex items-center gap-4 border-accent/40">
          <div className="h-11 w-11 icon-tile shrink-0"><Download size={20} /></div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold">Install Psalter on this device</div>
            <div className="text-sm text-muted">Free, works offline, opens like a normal app</div>
          </div>
          <span className="btn-primary h-9 px-3 text-sm">Install</span>
        </Link>
      )}

      <Tip id="home-start" title="New here? Start in 3 steps">
        1) Search a song in <b>Library</b>. 2) Build Sunday's songs in <b>Lineups</b>. 3) Tap <b>Present</b> or <b>Lead</b>.
        Need more? Open <a href="/help" className="underline font-semibold">Help & Guide</a>.
      </Tip>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <QuickAction to="/lineups" icon={<ListMusic size={22} />} label="Lineups" sub="Plan Sunday" />
        <QuickAction to="/live" icon={<Radio size={22} />} label="Lead" sub="Everyone follows you" />
        <QuickAction to="/studio" icon={<AudioWaveform size={22} />} label="Studio" sub="Tuner, metronome, pads" />
        <QuickAction to="/library?f=favorites" icon={<Heart size={22} />} label="Favorites" sub={`${favorites.size} saved`} />
      </div>

      {sotd && (
        <Link to={`/song/${sotd.id}`} className="block card p-6 md:p-8 relative overflow-hidden group">
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-accent/10 blur-2xl group-hover:bg-accent/20 transition" />
          <div className="flex items-center gap-2 text-accent text-sm font-semibold">
            <Sparkles size={16} /> Song of the Day
          </div>
          <h2 className="font-serif text-2xl md:text-3xl font-semibold mt-3">{sotd.title}</h2>
          <p className="text-muted">{sotd.artist}</p>
          <blockquote className="font-serif italic text-lg mt-4 text-ink/90 leading-relaxed">
            {firstLines?.map((l, i) => <div key={i}>{l}</div>)}
          </blockquote>
          <div className="flex items-center gap-2 mt-4">
            <TypeBadge type={sotd.type} />
            {sotd.scripture?.[0] && <span className="text-sm text-muted">· {sotd.scripture[0]}</span>}
          </div>
        </Link>
      )}

      {recent.length > 0 && (
        <section>
          <h2 className="section-title flex items-center gap-2 mb-2 px-1"><Clock size={14} /> Recently opened</h2>
          <div className="card p-1">{recent.map((s) => <SongRow key={s!.id} song={s!} />)}</div>
        </section>
      )}

      {favs.length > 0 && (
        <section>
          <h2 className="section-title flex items-center gap-2 mb-2 px-1"><Heart size={14} /> Favorites</h2>
          <div className="card p-1">{favs.map((s) => <SongRow key={s!.id} song={s!} />)}</div>
        </section>
      )}

      {songs.length === 0 && <EmptyLibraryStart />}
      {songs.length > 0 && songs.length < 20 && <HymnPackOffer compact />}

      {recent.length === 0 && songs.length > 0 && (
        <section>
          <h2 className="section-title mb-2 px-1">Start with a song</h2>
          <div className="card p-1">{songs.slice(0, 5).map((s) => <SongRow key={s.id} song={s} />)}</div>
        </section>
      )}
    </div>
  );
}

function QuickAction({ to, icon, label, sub }: { to: string; icon: React.ReactNode; label: string; sub: string }) {
  return (
    <Link to={to} className="card p-4 hover:border-accent/50 transition active:scale-[0.98]">
      <div className="h-10 w-10 icon-tile">{icon}</div>
      <div className="font-semibold mt-3">{label}</div>
      <div className="text-xs text-muted">{sub}</div>
    </Link>
  );
}
