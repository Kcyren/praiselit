import { Link } from 'react-router-dom';
import { Search, ListMusic, Radio, AudioWaveform, Heart, Clock, Sparkles, Settings, LifeBuoy, Download, FileUp, BookOpen, Menu } from 'lucide-react';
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

/**
 * Home. Phones: one column. Laptops (xl+): wider page, two columns: Song of the Day on the
 * left, your recent / favorite songs on the right, so big screens aren't mostly empty.
 */
export function HomePage() {
  const { songs, byId } = useLibrary();
  const { history, favorites } = useUserData();
  const installed = useInstall((s) => s.installed);
  const church = useChurch((s) => s.profile);
  const sotd = songOfTheDay(songs);
  const firstLines = sotd
    ? parseChordPro(sotd.body).sections[0]?.lines.filter((l) => l.kind === 'lyric').slice(0, 4).map((l) => (l as { text: string }).text)
    : [];
  const recent = history.map((h) => byId.get(h.songId)).filter(Boolean).slice(0, 6);
  const favs = [...favorites].map((id) => byId.get(id)).filter(Boolean).slice(0, 6);
  const seen = new Set([...recent, ...favs].map((s) => s!.id));
  const suggestions = songs.filter((s) => !seen.has(s.id) && s.id !== sotd?.id).slice(0, 6 - recent.length);
  const sideLists = recent.length > 0 || favs.length > 0 || songs.length > 0;

  return (
    <div className="max-w-4xl xl:max-w-6xl 2xl:max-w-7xl mx-auto px-4 md:px-8 xl:px-12 pt-6 md:pt-10 xl:pt-14 pb-8 space-y-8">
      <div className="flex items-center justify-between gap-1 md:hidden">
        <div className="min-w-0 flex items-center gap-1">
          <button className="icon-btn h-10 w-10 -ml-2 shrink-0" onClick={() => window.dispatchEvent(new Event('psalter:open-menu'))} aria-label="Open menu" title="Menu">
            <Menu size={22} />
          </button>
          <Logo />
        </div>
        <div className="flex items-center shrink-0">
          <Link to="/help" className="flex flex-col items-center justify-center gap-0.5 min-w-[2.5rem] h-12 px-1 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label="Help and guide"><LifeBuoy size={20} /><span className="text-[0.625rem] font-medium leading-none">Help</span></Link>
          <ThemeToggle />
          <Link to="/settings" className="flex flex-col items-center justify-center gap-0.5 min-w-[2.5rem] h-12 px-1 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label="Settings"><Settings size={20} /><span className="text-[0.625rem] font-medium leading-none">Settings</span></Link>
        </div>
      </div>

      <div className="xl:flex xl:items-end xl:gap-10 space-y-6 xl:space-y-0">
        <div className="xl:flex-1">
          <p className="text-muted xl:text-lg">{greeting()}{church.name ? `, ${church.name}` : ''}</p>
          <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl xl:text-5xl font-semibold mt-1 leading-tight">What will we sing today?</h1>
        </div>
        <Link to="/library" className="input flex items-center gap-3 text-muted hover:border-accent/50 xl:w-[28rem] xl:h-14 xl:text-lg" aria-label="Search songs">
          <Search size={20} /> Search songs, artists or lyrics…
        </Link>
      </div>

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

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 xl:gap-4">
        <QuickAction to="/lineups" icon={<ListMusic size={22} />} label="Lineups" sub="Plan Sunday" />
        <QuickAction to="/live" icon={<Radio size={22} />} label="Lead" sub="Everyone follows you" />
        <QuickAction to="/studio" icon={<AudioWaveform size={22} />} label="Studio" sub="Tuner, metronome, pads" />
        <QuickAction to="/library?f=favorites" icon={<Heart size={22} />} label="Favorites" sub={`${favorites.size} saved`} />
        <QuickAction to="/library/import" icon={<FileUp size={22} />} label="Add songs" sub="PDF, Word, PowerPoint, photo" />
        <QuickAction to="/bible" icon={<BookOpen size={22} />} label="Bible" sub="English & Tagalog, offline" />
      </div>

      <div className={`grid gap-8 items-start ${sideLists ? 'xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : ''}`}>
        <div className="space-y-8 min-w-0">
          {sotd && (
            <Link to={`/song/${sotd.id}`} className="block card p-6 md:p-8 xl:p-10 relative overflow-hidden group">
              <div className="absolute -right-10 -top-10 h-48 w-48 xl:h-72 xl:w-72 rounded-full bg-accent/10 blur-2xl group-hover:bg-accent/20 transition" />
              <div className="flex items-center gap-2 text-accent text-sm font-semibold">
                <Sparkles size={16} /> Song of the Day
              </div>
              <h2 className="font-serif text-2xl md:text-3xl xl:text-4xl font-semibold mt-3">{sotd.title}</h2>
              <p className="text-muted xl:text-lg">{sotd.artist}</p>
              <blockquote className="font-serif italic text-lg xl:text-xl mt-4 xl:mt-6 text-ink/90 leading-relaxed">
                {firstLines?.map((l, i) => <div key={i} className={i > 1 ? 'hidden xl:block' : ''}>{l}</div>)}
              </blockquote>
              <div className="flex items-center gap-2 mt-4 xl:mt-6">
                <TypeBadge type={sotd.type} />
                {sotd.scripture?.[0] && <span className="text-sm text-muted">· {sotd.scripture[0]}</span>}
              </div>
            </Link>
          )}
          {songs.length === 0 && <EmptyLibraryStart />}
          {songs.length > 0 && songs.length < 20 && <HymnPackOffer compact />}
        </div>

        {sideLists && (
          <div className="space-y-8 min-w-0">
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
            {recent.length < 3 && suggestions.length > 0 && (
              <section>
                <h2 className="section-title mb-2 px-1">{recent.length ? 'More from your library' : 'Start with a song'}</h2>
                <div className="card p-1">{suggestions.map((s) => <SongRow key={s.id} song={s} />)}</div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function QuickAction({ to, icon, label, sub, className = '' }: { to: string; icon: React.ReactNode; label: string; sub: string; className?: string }) {
  return (
    <Link to={to} className={`card p-4 xl:p-5 hover:border-accent/50 transition active:scale-[0.98] ${className}`}>
      <div className="h-10 w-10 xl:h-12 xl:w-12 icon-tile">{icon}</div>
      <div className="font-semibold mt-3 xl:text-lg">{label}</div>
      <div className="text-xs xl:text-sm text-muted">{sub}</div>
    </Link>
  );
}
