import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLibrary } from '../lib/library';
import { creditLine } from '../lib/credits';
import { PageHeader } from '../components/ui';

/** Contact for copyright owners. Set VITE_CONTACT_EMAIL in apps/web/.env.local. */
const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? '';

export function CreditsPage() {
  const songs = useLibrary((s) => s.songs);
  const official = useMemo(() => songs.filter((s) => s.source === 'official'), [songs]);

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader back title="Credits & Copyright" />
      <article className="px-4 md:px-8">
        <div className="card p-6 md:p-10 font-serif leading-relaxed text-[1.0625rem] space-y-5">
          <p className="text-sm font-sans text-muted uppercase tracking-[0.14em]">A statement of gratitude and respect</p>

          <p>To every songwriter, composer, translator and publisher whose work is sung through Psalter:</p>

          <p>
            Thank you. The songs in this app are your work, offered to the Church. Psalter exists to help congregations
            and worship teams sing them faithfully, and it does so with full respect for your rights.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">Ownership</h2>
          <p>
            All songs, lyrics, melodies and chord arrangements remain the property of their respective authors,
            composers and copyright holders. Psalter claims no ownership of any song. Each song shows its writer and, where
            applicable, its copyright notice and CCLI song number.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">The official library</h2>
          <p>
            The songs provided by Psalter are hymns in the <strong>public domain</strong>: their authors' copyright has
            expired, and they belong freely to all. Further songs are added only when they are in the public domain or
            when their rights holders have given permission.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">Sources</h2>
          <p>
            Many hymn texts come from <strong>The Open Hymnal Project</strong> (openhymnal.org), a collection of public-domain
            hymns carefully checked for copyright. Their four-part harmony is the basis of the chords we show, and their freely
            distributable piano recordings play in “Play along”. Each song lists its author, translator, composer and source. Our thanks
            to the volunteers who keep these treasures of the faith freely available.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">Songs added by users</h2>
          <p>
            Churches and individuals may enter songs on their own devices. These remain private to that device unless the
            user shares them. Users are responsible for holding the appropriate licence, such as a{' '}
            <strong>CCLI Church Copyright Licence</strong>, before projecting, printing or sharing copyrighted
            songs. Psalter shows copyright and CCLI details on slides to help churches report their usage.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">Recordings & videos</h2>
          <p>
            Where a song links to a recording, Psalter embeds the official upload from the artist or their label
            using YouTube's own player, so the creator receives the view. Psalter does not host, download or alter any
            recording. All videos remain the property of their owners and are subject to YouTube's Terms of Service.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">For rights holders</h2>
          <p>
            If you are the owner of a song and would like it credited differently, added with your permission, or removed,
            please contact us{CONTACT ? (
              <> at <a className="underline text-accent" href={`mailto:${CONTACT}`}>{CONTACT}</a></>
            ) : (
              <> as described in our <Link className="underline text-accent" to="/terms#takedown">takedown process</Link></>
            )}
            . We will respond promptly and act in good faith.
          </p>

          <h2 className="font-sans text-base font-semibold uppercase tracking-wider pt-2">Scripture</h2>
          <p>Scripture quotations are from the World English Bible (WEB), which is in the public domain.</p>
          <p>
            The offline Bible offers public-domain translations (KJV, Ang Biblia 1905, WEB, WEBBE, ASV, BBE, Darby, Douay-Rheims, YLT) from
            github.com/thiagobodruk/bible, and the <b>Tagalog Unlocked Literal Bible</b>, © 2018 Door43 World Missions Community, used under the
            Creative Commons Attribution-ShareAlike 4.0 licence (creativecommons.org/licenses/by-sa/4.0), text from eBible.org, converted to
            Psalter's verse format without changing the wording.
          </p>
          <p>Copyrighted translations (for example Magandang Balita Biblia, NIV, ESV) are not included; they need permission from their publishers.</p>

          <div className="pt-4 border-t border-line/60">
            <p>With gratitude,</p>
            <p className="font-semibold mt-1">The Psalter Team</p>
            <p className="italic text-muted mt-3">Soli Deo Gloria. To God alone be the glory.</p>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="section-title mb-3 px-1">Songs in the official library</h2>
          <div className="card divide-y divide-line/50">
            {official.map((s) => (
              <Link key={s.id} to={`/song/${s.id}`} className="block px-5 py-3 hover:bg-raised">
                <div className="font-medium">{s.title}</div>
                <div className="text-sm text-muted">{creditLine(s)}</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-10 text-sm text-muted space-y-1 px-1">
          <h2 className="section-title mb-2">Software</h2>
          <p>Built with React, Vite, Tailwind CSS, Dexie, MiniSearch, Lucide icons and Supabase, each under its own open-source licence.</p>
          <p>Fonts: Inter, Lora and JetBrains Mono (SIL Open Font License).</p>
        </section>
      </article>
    </div>
  );
}
