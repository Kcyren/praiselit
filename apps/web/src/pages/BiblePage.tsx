import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Check, Copy, Download, Loader2, Plus, Trash2, ChevronLeft, ChevronRight, WifiOff } from 'lucide-react';
import { BIBLE_BOOKS, findBibleRefs, formatBibleRef, type BibleRef } from '@psalter/core';
import { TRANSLATIONS, bookName, chapterCount, getPassage, passageLines, searchBible, searchWords, translationById, useBible, wordRegex, type Passage, type SearchHit } from '../lib/bible';
import { useSets, noteItem } from '../lib/sets';
import { insertMessage, messageItem } from '../lib/message';
import { PageHeader, Segmented } from '../components/ui';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';
import { formatSchedule, lineupTitle, groupLineups } from './SetsPage';

type Ref = Pick<BibleRef, 'book' | 'chapter' | 'from' | 'to'>;

/** Offline Bible: read, compare English and Tagalog, and add verses to a lineup as slides. */
export function BiblePage() {
  const nav = useNavigate();
  const bible = useBible();
  const { installed, ready, load, main, second, choose, downloading, error } = bible;
  const [q, setQ] = useState('');
  const [ref, setRef] = useState<Ref>({ book: 42, chapter: 3, from: 16 });
  const [passages, setPassages] = useState<Passage[]>([]);
  const [chapters, setChapters] = useState(0);
  const [manage, setManage] = useState(false);
  const [toLineup, setToLineup] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (ready && !installed.length) setManage(true);
  }, [ready, installed.length]);

  // Typing a reference jumps there.
  const typed = useMemo(() => findBibleRefs(q)[0], [q]);
  useEffect(() => {
    if (typed) setRef({ book: typed.book, chapter: typed.chapter, from: typed.from, to: typed.to });
  }, [typed]);

  useEffect(() => {
    let live = true;
    const ids = [main, ...(second ? [second] : [])].filter((id) => installed.includes(id));
    void Promise.all(ids.map((id) => getPassage(id, ref))).then((ps) => live && setPassages(ps.filter((p): p is Passage => !!p)));
    void chapterCount(main, ref.book).then((n) => live && setChapters(n));
    return () => {
      live = false;
    };
  }, [ref, main, second, installed]);

  // Not a reference but real words: search the Bible for them.
  const searching = !typed && searchWords(q).length > 0 && q.trim().length >= 2;
  const whole = ref.from === undefined;
  /** Read this translation: it takes the place of the one in the same language (or becomes the only one). */
  const readWith = (id: string) => {
    const lang = translationById(id)?.lang;
    if (second && translationById(second)?.lang === lang) choose({ second: id });
    else if (second && translationById(main)?.lang === lang) choose({ main: id });
    else choose({ main: id, second: null });
  };
  const go = (chapter: number) => setRef({ book: ref.book, chapter });

  const copy = async () => {
    const text = passages.map((p) => `${p.ref} (${p.translation.short})\n${passageLines(p).join('\n')}`).join('\n\n');
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="max-w-4xl mx-auto pb-16">
      <PageHeader
        title="Bible"
        subtitle="Offline · English & Tagalog · add verses to your slides"
        actions={<button className="btn-soft h-10 px-3" onClick={() => setManage(true)}><Download size={16} /> Translations</button>}
      />
      <div className="px-4 md:px-8 space-y-4">
        <Tip id="bible-how" title="Verses on your slides">
          Type a verse like <b>John 3:16-18</b> or <b>Juan 3:16</b>, or a word like <b>love</b> or <b>pag-ibig</b> to find every verse with it. Tap <b>Add to lineup</b> to make slides. In lineup notes and slide pages,
          Psalter also spots verses you type and offers <b>Insert</b>. Pick a second translation to show English and Tagalog side by side.
        </Tip>

        {installed.length > 0 && (
          <>
            <div className="card p-3 space-y-3">
              <input className="input text-base" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Verse (John 3:16, Awit 23) or a word (love, pag-ibig)" aria-label="Find a verse or search words" />
              <div className="flex flex-wrap gap-2">
                <select className="input h-10 w-auto flex-1 min-w-[9rem]" value={ref.book} onChange={(e) => setRef({ book: Number(e.target.value), chapter: 1 })} aria-label="Book">
                  {BIBLE_BOOKS.map(([en, tl], i) => <option key={i} value={i}>{en}{tl !== en ? ` · ${tl}` : ''}</option>)}
                </select>
                <select className="input h-10 w-24" value={ref.chapter} onChange={(e) => go(Number(e.target.value))} aria-label="Chapter">
                  {Array.from({ length: Math.max(chapters, ref.chapter) }, (_, i) => <option key={i} value={i + 1}>Ch. {i + 1}</option>)}
                </select>
              </div>
              <ReadIn />
            </div>

            {searching ? (
              <SearchResults q={q} all={installed} ids={[main, ...(second ? [second] : [])].filter((id) => installed.includes(id))} onOpen={(h) => { setQ(''); setRef({ book: h.book, chapter: h.chapter, from: h.verse }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            ) : (
            <>
            <div className="flex items-center gap-2">
              <button className="btn-ghost h-10 px-2" disabled={ref.chapter <= 1} onClick={() => go(ref.chapter - 1)}><ChevronLeft size={18} /> Prev</button>
              <h2 className="flex-1 text-center font-serif text-xl font-semibold truncate">
                {formatBibleRef(ref)}
              </h2>
              <button className="btn-ghost h-10 px-2" disabled={!chapters || ref.chapter >= chapters} onClick={() => go(ref.chapter + 1)}>Next <ChevronRight size={18} /></button>
            </div>
            {!whole && <button className="text-sm text-accent font-medium" onClick={() => go(ref.chapter)}>Show the whole chapter</button>}

            <div className={`grid gap-3 ${passages.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {passages.map((p) => (
                <article key={p.translation.id} className="card p-4">
                  <div className="text-xs font-semibold text-accent mb-2">{p.ref} · {p.translation.short}</div>
                  <div className="space-y-1.5 font-serif text-[1.0625rem] leading-relaxed">
                    {p.verses.map((v) => (
                      <p key={v.n}>
                        <button className="text-xs font-sans font-bold text-muted align-super mr-1 hover:text-accent" title="Show from this verse" onClick={() => setRef({ book: ref.book, chapter: ref.chapter, from: v.n, to: ref.to && ref.to > v.n ? ref.to : undefined })}>{v.n}</button>
                        {v.text}
                      </p>
                    ))}
                  </div>
                  {p.translation.credit && <p className="text-[0.6875rem] text-muted mt-3">{p.translation.credit}</p>}
                </article>
              ))}
              {!passages.length && <p className="text-muted text-sm">Not found in this translation.</p>}
            </div>

            {passages.length > 0 && (
              <div className="sticky bottom-20 md:bottom-4 z-20 card p-2 flex gap-2 shadow-lift">
                <button className="btn-primary flex-1" onClick={() => setToLineup(true)}><Plus size={18} /> Add to lineup</button>
                <button className="btn-soft" onClick={() => void copy()}>{copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy'}</button>
              </div>
            )}
            </>
            )}
          </>
        )}

        {ready && !installed.length && (
          <div className="card p-6 text-center">
            <BookOpen size={32} className="mx-auto text-accent" />
            <h2 className="font-semibold text-lg mt-3">Download a Bible once</h2>
            <p className="text-sm text-muted mt-1">About 4–5 MB each. After that it works with no internet.</p>
            <button className="btn-primary mt-4" onClick={() => setManage(true)}><Download size={18} /> Choose translations</button>
          </div>
        )}
      </div>

      {manage && (
        <Sheet title="Bible translations" onClose={() => setManage(false)}>
          <div className="px-2 pb-3 space-y-2">
            {installed.length > 0 && (
              <div className="card p-3 mb-1">
                <ReadIn />
              </div>
            )}
            <p className="text-sm text-muted px-1"><b>Get</b> downloads a Bible once (needs internet); after that it works offline. Get as many as you like, then tap <b>Use this</b> on the one to read. All are free to show and print.</p>
            {error && <p className="text-sm text-danger px-1 flex gap-1.5"><WifiOff size={15} className="shrink-0 mt-0.5" /> {error}</p>}
            {([['tl', 'Tagalog'], ['en', 'English']] as const).map(([lang, label]) => (
              <section key={lang} className="space-y-2 pt-1">
                <h3 className="section-title px-1 pt-2">{label}</h3>
                {TRANSLATIONS.filter((t) => t.lang === lang).map((t) => {
                  const has = installed.includes(t.id);
                  const inUse = t.id === main || t.id === second;
                  const dl = downloading?.id === t.id;
                  return (
                    <div key={t.id} className={`card p-3 flex items-start gap-3 ${inUse ? 'border-ok/50' : ''}`}>
                      <span className="flex-1 min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <b className="font-semibold">{t.short}</b>
                          {t.suggested && <span className="pill text-[0.6875rem] bg-accent/15 text-accent">Suggested</span>}
                          {inUse && <span className="pill text-[0.6875rem] bg-ok/15 text-ok"><Check size={12} /> In use</span>}
                        </span>
                        <span className="block text-sm font-medium mt-0.5">{t.name}</span>
                        <span className="block text-sm text-muted mt-0.5">{t.about}</span>
                        <span className="block text-xs text-muted mt-1">{has ? 'On this device' : `${t.mb} MB download`}{t.credit ? ' · Free to use with credit' : ' · Public domain'}</span>
                        {dl && <span className="block h-1.5 rounded-full bg-raised mt-2 overflow-hidden"><span className="block h-full bg-accent transition-all" style={{ width: `${Math.round(downloading!.progress * 100)}%` }} /></span>}
                      </span>
                      <span className="flex flex-col items-stretch gap-1 shrink-0">
                        {has ? (
                          <>
                            {!inUse && <button className="btn-soft h-9 px-3 text-sm" onClick={() => readWith(t.id)}>Use this</button>}
                            <button className="btn-ghost h-9 px-2.5 text-sm hover:text-danger" onClick={() => { if (confirm(`Remove ${t.short} from this device?`)) void bible.remove(t.id); }}><Trash2 size={15} /> Remove</button>
                          </>
                        ) : (
                          <button className="btn-soft h-9 px-3 text-sm" disabled={!!downloading} onClick={() => void bible.download(t.id)}>
                            {dl ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} {dl ? `${Math.round(downloading!.progress * 100)}%` : 'Get'}
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })}
              </section>
            ))}
            {installed.length > 0 && <button className="btn-primary w-full" onClick={() => setManage(false)}>Done</button>}
          </div>
        </Sheet>
      )}

      {toLineup && <AddToLineup passages={passages} onClose={() => setToLineup(false)} onDone={(id) => nav(`/lineups/${id}`)} />}
    </div>
  );
}

function AddToLineup({ passages, onClose, onDone }: { passages: Passage[]; onClose: () => void; onDone: (id: string) => void }) {
  const { sets, loaded, load, updateItems } = useSets();
  const [both, setBoth] = useState(passages.length > 1);
  const [message, setMessage] = useState(true);
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);
  const g = useMemo(() => groupLineups(sets), [sets]);
  const list = [...g.today, ...g.upcoming, ...g.undated];
  const add = async (id: string) => {
    const use = both ? passages : passages.slice(0, 1);
    const lines: string[] = [];
    for (const p of use) {
      if (use.length > 1) lines.push(`${p.ref} (${p.translation.short})`);
      lines.push(...passageLines(p));
    }
    const title = `${passages[0]!.ref}${use.length === 1 ? ` (${use[0]!.translation.short})` : ''}`;
    await updateItems(id, (items) => (message ? insertMessage(items, messageItem({ msg: 'verse', title, text: lines.join('\n') })) : [...items, { ...noteItem(title, lines.join('\n')), perSlide: 2 }]));
    onDone(id);
  };
  return (
    <Sheet title={`Add ${passages[0]?.ref ?? ''}`} onClose={onClose}>
      <div className="px-2 pb-3 space-y-2">
        {passages.length > 1 && (
          <label className="flex items-center gap-2 text-sm px-1 cursor-pointer">
            <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} /> Both translations ({passages.map((p) => p.translation.short).join(' + ')})
          </label>
        )}
        <label className="flex items-center gap-2 text-sm px-1 cursor-pointer">
          <input type="checkbox" checked={message} onChange={(e) => setMessage(e.target.checked)} /> In the Message (the pastor&apos;s section)
        </label>
        <p className="text-xs text-muted px-1">Long passages continue on more slides. You can change it in the lineup.</p>
        {list.map((s) => {
          const t = lineupTitle(s);
          return (
            <button key={s.id} className="card w-full p-3 text-left hover:border-accent/50" onClick={() => void add(s.id)}>
              <div className="font-medium truncate">{t.main}{t.sub ? ` · ${t.sub}` : ''}</div>
              <div className="text-xs text-muted">{formatSchedule(s.scheduledAt) ?? 'No date'}</div>
            </button>
          );
        })}
        {!list.length && <p className="text-sm text-muted px-1">No upcoming lineups. Make one in Lineups first.</p>}
      </div>
    </Sheet>
  );
}

type ReadMode = 'en' | 'tl' | 'both';

/** "Read in: English / Tagalog / Both" plus a version picker when a language has more than one Bible. */
function ReadIn() {
  const { installed, main, second, choose } = useBible();
  const ofLang = (lang: 'en' | 'tl') => installed.filter((id) => translationById(id)?.lang === lang);
  const en = ofLang('en');
  const tl = ofLang('tl');
  const shown = [main, ...(second ? [second] : [])];
  const curEn = shown.find((id) => en.includes(id)) ?? en[0];
  const curTl = shown.find((id) => tl.includes(id)) ?? tl[0];
  const mode: ReadMode = second && curEn && curTl ? 'both' : translationById(main)?.lang === 'tl' ? 'tl' : 'en';

  const pick = (m: ReadMode, v: { en?: string; tl?: string } = {}) => {
    const e = v.en ?? curEn;
    const t = v.tl ?? curTl;
    if (m === 'en' && e) choose({ main: e, second: null });
    else if (m === 'tl' && t) choose({ main: t, second: null });
    else if (m === 'both' && e && t) choose({ main: e, second: t });
  };

  const options: { value: ReadMode; label: string }[] = [];
  if (en.length) options.push({ value: 'en', label: 'English' });
  if (tl.length) options.push({ value: 'tl', label: 'Tagalog' });
  if (en.length && tl.length) options.push({ value: 'both', label: 'Both' });

  const versionSelect = (lang: 'en' | 'tl', ids: string[], cur: string | undefined) =>
    ids.length > 1 && (
      <label className="flex items-center gap-2 text-sm min-w-0 flex-1">
        <span className="text-muted shrink-0">{lang === 'en' ? 'English version' : 'Tagalog version'}</span>
        <select className="input h-9 flex-1 min-w-0" value={cur} onChange={(e) => pick(mode, { [lang]: e.target.value })}>
          {ids.map((id) => {
            const t = translationById(id)!;
            return <option key={id} value={id}>{t.short} · {t.name}</option>;
          })}
        </select>
      </label>
    );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Read in</span>
        {options.length > 1 ? (
          <Segmented size="sm" value={mode} onChange={(m) => pick(m)} options={options} />
        ) : (
          <span className="font-medium">{options[0]?.label}</span>
        )}
      </div>
      {(mode !== 'tl' ? versionSelect('en', en, curEn) : null)}
      {(mode !== 'en' ? versionSelect('tl', tl, curTl) : null)}
    </div>
  );
}

/** Word search results: book, chapter and verse, with the searched words in bold. */
function SearchResults({ q, ids, all, onOpen }: { q: string; ids: string[]; all: string[]; onOpen: (h: SearchHit) => void }) {
  const [res, setRes] = useState<{ q: string; hits: SearchHit[]; total: number; elsewhere: boolean } | null>(null);
  const [limit, setLimit] = useState(50);
  useEffect(() => setLimit(50), [q]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      const run = (list: string[]) => Promise.all(list.map((id) => searchBible(id, q, 500)));
      void (async () => {
        let rs = await run(ids);
        let elsewhere = false;
        // Nothing in the Bible(s) being read (e.g. English words while reading Tagalog): try the others.
        if (!rs.some((r) => r.total) && all.some((id) => !ids.includes(id))) {
          rs = await run(all.filter((id) => !ids.includes(id)));
          elsewhere = rs.some((r) => r.total > 0);
        }
        if (!live) return;
        const hits = rs.flatMap((r) => r.hits).sort((a, b) => a.book - b.book || a.chapter - b.chapter || a.verse - b.verse);
        setRes({ q, hits, total: rs.reduce((n, r) => n + r.total, 0), elsewhere });
      })();
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, ids.join(','), all.join(',')]);

  const re = useMemo(() => wordRegex(searchWords(q)), [q]);
  const bold = (full: string) => {
    // Long verse with the word far in: start the preview a little before it ("… word …").
    re.lastIndex = 0;
    const first = re.exec(full);
    re.lastIndex = 0;
    let text = full;
    if (first && first.index > 70) {
      const cut = full.lastIndexOf(' ', first.index - 40);
      if (cut > 0) text = '… ' + full.slice(cut + 1);
    }
    const out: ReactNode[] = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      const start = m.index! + m[1]!.length;
      // Bold the whole word, not only the part typed ("love" in "loved").
      let end = start + m[2]!.length;
      while (end < text.length && /[\p{L}\p{N}]/u.test(text[end]!)) end++;
      out.push(text.slice(last, start), <b key={start} className="text-accent font-semibold">{text.slice(start, end)}</b>);
      last = end;
    }
    out.push(text.slice(last));
    return out;
  };

  if (!res) return <p className="text-sm text-muted flex items-center gap-2 px-1"><Loader2 size={15} className="animate-spin" /> Searching…</p>;
  if (!res.hits.length) return <p className="text-sm text-muted px-1">No verses with “{res.q}”. Try fewer words, or download a Bible in the other language.</p>;
  const shown = res.hits.slice(0, limit);
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted px-1">
        <b className="text-ink">{res.total}</b> verse{res.total === 1 ? '' : 's'} with “{res.q}”{res.elsewhere ? ' in your other Bibles' : ''}{res.total > res.hits.length ? ` (first ${res.hits.length} shown)` : ''}. Tap one to read it.
      </p>
      <ul className="space-y-2">
        {shown.map((h) => (
          <li key={`${h.translation.id}-${h.book}-${h.chapter}-${h.verse}`}>
            <button className="card w-full text-left p-3 hover:border-accent/50 transition" onClick={() => onOpen(h)}>
              <span className="flex items-center gap-2 text-xs font-semibold text-accent">
                {bookName(h.book, h.translation.lang)} {h.chapter}:{h.verse}
                {(ids.length > 1 || res.elsewhere) && <span className="pill bg-raised text-muted font-medium">{h.translation.short}</span>}
              </span>
              <span className="block font-serif text-[1rem] leading-relaxed mt-1 line-clamp-3">{bold(h.text)}</span>
            </button>
          </li>
        ))}
      </ul>
      {res.hits.length > limit && <button className="btn-soft w-full" onClick={() => setLimit((n) => n + 50)}>Show more</button>}
    </div>
  );
}
