import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';

const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? '';
const UPDATED = 'December 3, 2026';

function Contact() {
  return CONTACT ? (
    <a className="underline text-accent" href={`mailto:${CONTACT}`}>{CONTACT}</a>
  ) : (
    <Link className="underline text-accent" to="/request">our contact form</Link>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader back title="Terms of Use" subtitle={`Last updated ${UPDATED}`} />
      <article className="px-4 md:px-8">
        <nav className="card p-4 mb-6 text-sm flex flex-wrap gap-x-4 gap-y-2">
          <a href="#terms" className="text-accent hover:underline">1. Terms of Use</a>
          <a href="#copyright" className="text-accent hover:underline">2. Copyright Notice</a>
          <a href="#submissions" className="text-accent hover:underline">3. Submission Rules</a>
          <a href="#takedown" className="text-accent hover:underline">4. Copyright & Takedown</a>
          <a href="#privacy" className="text-accent hover:underline">5. Privacy</a>
        </nav>

        <div className="card p-6 md:p-10 leading-relaxed space-y-4 text-[16px] [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:pt-6 [&_h2]:scroll-mt-6 [&_h3]:font-semibold [&_h3]:pt-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5">
          <p>
            Welcome to Psalter. By using the Psalter website or app (“Psalter”, “we”, “us”), you agree to these terms.
            Please read them carefully. If you do not agree, please do not use Psalter.
          </p>

          <h2 id="terms">1. Terms of Use</h2>
          <h3>1.1 Purpose</h3>
          <p>
            Psalter is a tool for Christian worship: displaying song lyrics and chords, preparing set lists and slides,
            and coordinating worship teams. It is offered free of charge and without any user account.
          </p>
          <h3>1.2 Your personal library</h3>
          <ul>
            <li>You may type, paste or import songs into your personal library. These songs are stored <strong>only on your own device</strong>.</li>
            <li>
              <strong>You are responsible</strong> for having the necessary rights or licences for any song you enter,
              project, print, stream or share. For copyrighted songs, this usually means a valid church copyright licence
              (for example a CCLI Church Copyright Licence and, for livestreams, a streaming licence).
            </li>
            <li>Editing an official song creates your own private copy; the official song is never changed.</li>
          </ul>
          <h3>1.3 Acceptable use</h3>
          <ul>
            <li>Use Psalter for worship, ministry, rehearsal and personal devotion.</li>
            <li>Do not use Psalter to distribute copyrighted material without permission, or to upload content that is unlawful, hateful or misleading.</li>
            <li>Do not attempt to disrupt the service, abuse the request form or access the admin area without authorisation.</li>
          </ul>
          <h3>1.4 External links</h3>
          <p>
            Songs may link to official recordings on third-party platforms such as YouTube. Those platforms have their
            own terms and privacy policies. Psalter embeds such recordings using the platform's own player and does not host,
            download or alter any recording.
          </p>
          <h3>1.5 No warranty</h3>
          <p>
            Psalter is provided “as is”. We work carefully to keep lyrics, chords and credits accurate, but we cannot guarantee
            that every detail is free of error. Your on-device data is your responsibility, so please use the backup and
            share features to keep copies.
          </p>
          <h3>1.6 Changes</h3>
          <p>We may update these terms. The “last updated” date above will change, and continued use means you accept the updated terms.</p>

          <h2 id="copyright">2. Copyright Notice</h2>
          <ul>
            <li>All songs, lyrics, melodies and chord arrangements remain the property of their respective authors, composers and publishers. Psalter claims no ownership of any song.</li>
            <li>Psalter's official library contains songs that are in the <strong>public domain</strong>, or that are used with the <strong>permission</strong> of the rights holder. The rights status of every official song is checked individually before publication. A hymn is never assumed to be public domain only because it is old, because a newer translation, arrangement or added verse may still be protected.</li>
            <li>Each song displays its author credit and copyright or public-domain status, including the CCLI song number where applicable.</li>
            <li>The Psalter app, its design, code and original text are © Psalter. The “Psalter” name and logo may not be used to imply endorsement.</li>
          </ul>

          <h2 id="submissions">3. Submission Rules</h2>
          <p>Anyone may request a song for the official library. By submitting, you confirm that:</p>
          <ul>
            <li>The information you provide is accurate to the best of your knowledge, including the title and the songwriter credit.</li>
            <li>If you tick “I wrote this song or have permission”, you are the songwriter or are authorised by the rights holder, and you grant Psalter a free, non-exclusive permission to display the song in the app with full credit. Songwriters may withdraw this permission at any time.</li>
            <li>Any links you provide point to <strong>official</strong> uploads by the artist, label or publisher.</li>
          </ul>
          <p>
            Every submission is reviewed by our team before publication. We publish only songs that are verified public domain
            or for which permission has been confirmed. We may edit submissions for formatting and accuracy, or decline them
            without giving a reason.
          </p>

          <h2 id="takedown">4. Copyright & Takedown Contact</h2>
          <p>
            We respect songwriters and publishers. If you believe content in Psalter's official library infringes your rights,
            or if you would like your song credited differently, please contact us at <Contact /> with:
          </p>
          <ul>
            <li>your name and contact details, and your relationship to the work (writer, publisher or authorised agent);</li>
            <li>the song title and where it appears in Psalter;</li>
            <li>a statement that you believe in good faith the use is not authorised.</li>
          </ul>
          <p>
            We will acknowledge your message promptly and remove or correct the content while we review it. Songs stored only
            on a user's own device are not visible to us and cannot be removed by us. Please contact that user or church directly.
          </p>

          <h2 id="privacy">5. Privacy</h2>
          <ul>
            <li>Psalter has <strong>no user accounts</strong> and does not collect your name, email or location.</li>
            <li>Your songs, set lists, favorites, history and settings are stored on your device only.</li>
            <li>When online, the app downloads the official song library. Song requests you choose to send are stored for review.</li>
            <li>Lead sessions pass only the current slide or section between connected devices and are not stored.</li>
          </ul>

          <p className="pt-6 text-muted">
            Questions? Contact us at <Contact />. See also <Link to="/credits" className="underline">Credits & Copyright</Link>.
          </p>
        </div>
      </article>
    </div>
  );
}
