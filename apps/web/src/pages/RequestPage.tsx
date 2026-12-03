import { useState } from 'react';
import { Send, CheckCircle2, WifiOff } from 'lucide-react';
import { submitSongRequest, supabaseConfigured } from '../lib/supabase';
import { PageHeader, Segmented, EmptyState } from '../components/ui';
import { useOnline } from '../components/Layout';

export function RequestPage() {
  const online = useOnline();
  const [form, setForm] = useState({ title: '', artist: '', type: 'praise' as 'praise' | 'worship', link: '', body: '', note: '', has_permission: false });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const up = (k: keyof typeof form, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  if (state === 'sent')
    return (
      <div className="max-w-xl mx-auto">
        <PageHeader back title="Request a song" />
        <EmptyState icon={<CheckCircle2 size={28} />} title="Thank you!" body="Your request was sent. Our team reviews every request, and approved songs appear in the library automatically." />
      </div>
    );

  return (
    <div className="max-w-xl mx-auto pb-12">
      <PageHeader back title="Request a song" subtitle="Ask us to add a song to the official library" />
      <form
        className="px-4 md:px-8 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!form.title.trim()) return;
          setState('sending');
          try {
            await submitSongRequest({ ...form, link: form.link || undefined, body: form.body || undefined, note: form.note || undefined });
            setState('sent');
          } catch (err) {
            setError((err as Error).message);
            setState('error');
          }
        }}
      >
        {(!online || !supabaseConfigured) && (
          <div className="card p-4 flex gap-3 text-sm">
            <WifiOff size={18} className="text-muted shrink-0" />
            <span>{!online ? 'You are offline. Requests need an internet connection.' : 'The song server is not connected yet. You can still add songs to your own device from the Library.'}</span>
          </div>
        )}
        <input className="input" placeholder="Song title *" value={form.title} onChange={(e) => up('title', e.target.value)} required />
        <input className="input" placeholder="Artist / songwriter" value={form.artist} onChange={(e) => up('artist', e.target.value)} />
        <Segmented value={form.type} onChange={(v) => up('type', v)} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} />
        <input className="input" placeholder="Official YouTube link (optional)" value={form.link} onChange={(e) => up('link', e.target.value)} />
        <textarea className="w-full h-40 rounded-xl bg-raised p-4 font-mono text-sm outline-none" placeholder="Lyrics & chords (optional)" value={form.body} onChange={(e) => up('body', e.target.value)} />
        <textarea className="w-full h-20 rounded-xl bg-raised p-4 text-sm outline-none" placeholder="Note to the team (optional)" value={form.note} onChange={(e) => up('note', e.target.value)} />
        <label className="flex items-start gap-3 card p-4 cursor-pointer">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[rgb(var(--accent))]" checked={form.has_permission} onChange={(e) => up('has_permission', e.target.checked)} />
          <span className="text-sm">
            <span className="font-medium">I wrote this song or have the owner's permission</span>
            <span className="block text-muted">Songs are added to the public library only if they are public domain or the owner has agreed. See the <a href="/terms#submissions" className="underline">Submission Rules</a>.</span>
          </span>
        </label>
        {state === 'error' && <p className="text-danger text-sm">{error}</p>}
        <button className="btn-primary w-full" disabled={!online || !supabaseConfigured || state === 'sending' || !form.title.trim()}>
          <Send size={18} /> {state === 'sending' ? 'Sending…' : 'Send request'}
        </button>
      </form>
    </div>
  );
}
