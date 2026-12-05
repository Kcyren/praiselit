import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X, Plus, Users, Music, Download, Share2, FileUp } from 'lucide-react';
import { ShareSetSheet } from '../components/ShareSet';
import { packLibrary } from '../lib/share';
import { guessLanguage, type SongRecord } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { daysSince, useUserData } from '../lib/userdata';
import { PageHeader, Segmented, SongRow, EmptyState, IconLabel } from '../components/ui';
import { EmptyLibraryStart, HymnPackOffer } from '../components/HymnPack';
import { Tip } from '../components/Tip';

const langCache = new WeakMap<SongRecord, string | undefined>();
/** The song's language: chosen by the person, or guessed from its words. */
function songLanguage(song: SongRecord): string | undefined {
  if (song.language) return song.language;
  if (!langCache.has(song)) langCache.set(song, guessLanguage(`${song.title} ${song.body}`));
  return langCache.get(song);
}

type TypeFilter = 'all' | 'praise' | 'worship' | 'mine' | 'favorites' | 'fresh';
type Sort = 'title' | 'artist' | 'recent';

export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const deferredQ = useDeferredValue(q);
  const [view, setView] = useState<'songs' | 'artists'>(params.get('artist') ? 'songs' : 'songs');
  const [filter, setFilter] = useState<TypeFilter>((params.get('f') as TypeFilter) ?? 'all');
  const [theme, setTheme] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('title');
  const [lang, setLang] = useState<'' | 'en' | 'tl'>('');
  const artist = params.get('artist');
  const { songs, byId, index } = useLibrary();
  const { favorites, lastPlayed } = useUserData();
  const [sharing, setSharing] = useState(false);
  const mineCount = songs.filter((s) => s.source === 'mine').length;

  const themes = useMemo(() => [...new Set(songs.flatMap((s) => s.themes ?? []))].sort(), [songs]);

  const results = useMemo(() => {
    let list: { song: SongRecord; hint?: string }[];
    if (deferredQ.trim()) {
      list = index
        .search(deferredQ)
        .map((h) => ({
          song: byId.get(h.id)!,
          hint: h.matchedIn === 'lyrics' && h.lyricLine ? `“${h.lyricLine}”` : h.matchedIn === 'aliases' ? `aka ${byId.get(h.id)!.aliases?.join(', ')}` : undefined,
        }))
        .filter((r) => r.song);
    } else {
      list = songs.map((song) => ({ song }));
    }
    list = list.filter(({ song }) => {
      if (artist && song.artist !== artist) return false;
      if (theme && !song.themes?.includes(theme)) return false;
      if (lang && songLanguage(song) !== lang) return false;
      switch (filter) {
        case 'praise':
        case 'worship':
          return song.type === filter;
        case 'mine':
          return song.source === 'mine';
        case 'favorites':
          return favorites.has(song.id);
        case 'fresh': {
          const d = daysSince(lastPlayed.get(song.id));
          return d === undefined || d >= 30;
        }
        default:
          return true;
      }
    });
    if (!deferredQ.trim()) {
      if (sort === 'artist') list.sort((a, b) => a.song.artist.localeCompare(b.song.artist) || a.song.title.localeCompare(b.song.title));
      if (sort === 'recent') list.sort((a, b) => (lastPlayed.get(b.song.id) ?? '').localeCompare(lastPlayed.get(a.song.id) ?? ''));
    }
    return list;
  }, [deferredQ, songs, byId, index, filter, theme, artist, favorites, lastPlayed, sort, lang]);

  const artists = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of songs) m.set(s.artist, (m.get(s.artist) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [songs]);

  const setQ = (v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set('q', v);
    else p.delete('q');
    setParams(p, { replace: true });
  };

  const FILTERS: { v: TypeFilter; label: string }[] = [
    { v: 'all', label: 'All' },
    { v: 'praise', label: 'Praise' },
    { v: 'worship', label: 'Worship' },
    { v: 'favorites', label: '♥ Favorites' },
    { v: 'mine', label: 'My Songs' },
    { v: 'fresh', label: 'Not played 30d' },
  ];

  return (
    <div className="max-w-4xl xl:max-w-6xl mx-auto">
      <PageHeader
        title="Library"
        subtitle={`${songs.length} songs · search by title, artist or any lyric line`}
        actions={
          <>
            <IconLabel to="/import" icon={<Download size={20} />} label="Receive" title="Songs or a lineup a friend shared (QR / file)" />
            <IconLabel icon={<Share2 size={20} />} label="Share" disabled={mineCount === 0} onClick={() => setSharing(true)} title={mineCount ? `Share all ${mineCount} of my songs` : 'Add your own songs first'} />
            <IconLabel to="/library/import" icon={<FileUp size={20} />} label="From files" title="Add songs from PDF, Word, PowerPoint or photos" />
            <Link to="/song/new/edit" className="btn-primary h-10 px-3 ml-1 shrink-0" aria-label="Add a song">
              <Plus size={18} /> <span>Add<span className="hidden min-[380px]:inline"> song</span></span>
            </Link>
          </>
        }
      />
      {sharing && <ShareSetSheet packed={packLibrary(songs)} onClose={() => setSharing(false)} />}

      <div className="sticky top-0 z-20 glass px-4 md:px-8 pt-1 pb-3 space-y-3">
        <div className="relative">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input pl-12 pr-12 text-base"
            placeholder="Search title, artist or lyrics"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
            enterKeyHint="search"
            aria-label="Search songs"
          />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 icon-btn h-9 w-9" onClick={() => setQ('')} aria-label="Clear search">
              <X size={18} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: 'songs', label: <span className="flex items-center gap-1.5"><Music size={15} />Songs</span> },
              { value: 'artists', label: <span className="flex items-center gap-1.5"><Users size={15} />Artists</span> },
            ]}
          />
          {view === 'songs' && (
            <div className="flex gap-2 w-full sm:w-auto sm:ml-auto">
              <select
                className="flex-1 min-w-0 sm:flex-none h-9 rounded-lg bg-raised px-2 text-sm text-ink outline-none"
                value={lang}
                onChange={(e) => setLang(e.target.value as '' | 'en' | 'tl')}
                aria-label="Language"
              >
                <option value="">Any language</option>
                <option value="en">English</option>
                <option value="tl">Tagalog</option>
              </select>
              {!q && (
                <select
                  className="flex-1 min-w-0 sm:flex-none h-9 rounded-lg bg-raised px-2 text-sm text-ink outline-none"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  aria-label="Sort"
                >
                  <option value="title">A–Z</option>
                  <option value="artist">By artist</option>
                  <option value="recent">Last played</option>
                </select>
              )}
            </div>
          )}
        </div>
        {view === 'songs' && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
            {FILTERS.map((f) => (
              <button key={f.v} className={`chip ${filter === f.v ? 'chip-on' : ''}`} onClick={() => setFilter(f.v)}>
                {f.label}
              </button>
            ))}
            <span className="w-px bg-line shrink-0 my-1" />
            {themes.map((t) => (
              <button key={t} className={`chip ${theme === t ? 'chip-on' : ''}`} onClick={() => setTheme(theme === t ? null : t)}>
                {t}
              </button>
            ))}
          </div>
        )}
        {artist && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">Artist:</span>
            <span className="chip chip-on">
              {artist}
              <button
                aria-label="Clear artist"
                onClick={() => {
                  const p = new URLSearchParams(params);
                  p.delete('artist');
                  setParams(p);
                }}
              >
                <X size={14} />
              </button>
            </span>
          </div>
        )}
      </div>

      <div className="px-4 md:px-8 pb-2">
        <Tip id="library-search" title="Search tricks">
          Type <b>any line you remember</b>, like “sweet the sound”. Use the chips to show only <b>Praise</b>, <b>Worship</b>, your <b>Favorites</b> or songs <b>not played in 30 days</b>.
        </Tip>
      </div>
      <div className="px-2 md:px-6 pb-8">
        {view === 'artists' ? (
          <ul>
            {artists.map(([name, count]) => (
              <li key={name}>
                <button
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-raised/70 text-left"
                  onClick={() => {
                    setView('songs');
                    setParams({ artist: name });
                  }}
                >
                  <div className="h-11 w-11 rounded-full bg-raised grid place-items-center font-semibold text-accent">
                    {name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{name}</div>
                    <div className="text-sm text-muted">{count} song{count > 1 ? 's' : ''}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : songs.length === 0 ? (
          <div className="px-2 md:px-2 py-2"><EmptyLibraryStart /></div>
        ) : results.length === 0 ? (
          <EmptyState
            icon={<Search size={28} />}
            title="No songs found"
            body={q ? 'Try a different word or a line from the lyrics, or add the song yourself.' : 'Nothing matches these filters yet.'}
            action={
              <div className="flex gap-2 justify-center flex-wrap">
                <Link to="/song/new/edit" className="btn-primary"><Plus size={18} /> Add it myself</Link>
                <Link to="/request" className="btn-soft">Request a song</Link>
              </div>
            }
          />
        ) : (
          <ul>
            {!q && songs.length < 20 && <li className="px-4 md:px-8 py-3"><HymnPackOffer compact /></li>}
            {results.map(({ song, hint }) => (
              <li key={song.id}>
                <SongRow song={song} hint={hint} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
