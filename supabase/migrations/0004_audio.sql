-- Sing-along / reference audio link per song (e.g. a public-domain piano recording).
-- Audio is linked, never stored, to stay within the free storage plan.
alter table public.songs add column if not exists audio_url text;
