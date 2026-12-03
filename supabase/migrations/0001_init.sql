-- Psalter: official song library schema.
-- Public visitors (anon) can only READ published content and SUBMIT song requests.
-- Only admins (rows in public.admins) can write. User data (folders, favorites,
-- edits) never touches the server: it lives on each device.

create extension if not exists pg_trgm;

-- ---------- admins ----------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- artists ----------
create table public.artists (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);

-- ---------- songs ----------
create table public.songs (
  id text primary key,                       -- slug, e.g. 'amazing-grace'
  title text not null,
  artist_id text references public.artists (id) on delete set null,
  type text not null check (type in ('praise', 'worship')),
  key text not null,
  tempo int check (tempo between 20 and 300),
  time_sig text,
  capo_needed boolean not null default false,
  capo_fret int check (capo_fret between 0 and 12),
  instruments text[] not null default '{}',
  themes text[] not null default '{}',
  scripture text[] not null default '{}',
  aliases text[] not null default '{}',
  ccli text,
  copyright text,
  year int,
  arrangement text,
  strumming text,
  body text not null,                        -- ChordPro
  youtube_url text,                          -- official upload by the artist/label (embedded player)
  -- Section timestamps for play-along auto-scroll: [{"step":0,"t":12.5}, ...]
  -- "step" indexes the song's arrangement order.
  sync_points jsonb not null default '[]'::jsonb,
  variant_of text references public.songs (id) on delete cascade,
  variant_name text,
  status text not null default 'published' check (status in ('published', 'draft')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index songs_updated_at_idx on public.songs (updated_at);
create index songs_title_trgm_idx on public.songs using gin (title gin_trgm_ops);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create trigger songs_touch before update on public.songs
for each row execute function public.touch_updated_at();

-- Deleted songs are kept as tombstones so offline devices can sync removals.
create table public.song_tombstones (
  id text primary key,
  deleted_at timestamptz not null default now()
);

create or replace function public.song_tombstone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.song_tombstones (id) values (old.id)
  on conflict (id) do update set deleted_at = now();
  return old;
end $$;

create trigger songs_tombstone after delete on public.songs
for each row execute function public.song_tombstone();

-- ---------- song packs (offline bundles) ----------
create table public.song_packs (
  id text primary key,
  name text not null,
  description text,
  cover_url text,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.song_pack_items (
  pack_id text references public.song_packs (id) on delete cascade,
  song_id text references public.songs (id) on delete cascade,
  sort int not null default 0,
  primary key (pack_id, song_id)
);

-- ---------- slide backgrounds ----------
create table public.backgrounds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,                         -- Supabase Storage public URL (compressed)
  thumb_url text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- song requests (no login) ----------
create table public.song_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  artist text check (char_length(artist) <= 200),
  type text check (type in ('praise', 'worship')),
  key text check (char_length(key) <= 8),
  body text check (char_length(body) <= 20000),
  link text check (char_length(link) <= 500),       -- e.g. official YouTube URL
  note text check (char_length(note) <= 2000),
  has_permission boolean not null default false,  -- "I own this / have permission"
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.admins enable row level security;
alter table public.artists enable row level security;
alter table public.songs enable row level security;
alter table public.song_tombstones enable row level security;
alter table public.song_packs enable row level security;
alter table public.song_pack_items enable row level security;
alter table public.backgrounds enable row level security;
alter table public.song_requests enable row level security;

create policy "admins read self" on public.admins for select using (user_id = auth.uid());

create policy "public read artists" on public.artists for select using (true);
create policy "admin write artists" on public.artists for all using (public.is_admin()) with check (public.is_admin());

create policy "public read published songs" on public.songs for select
  using (status = 'published' or public.is_admin());
create policy "admin write songs" on public.songs for all using (public.is_admin()) with check (public.is_admin());

create policy "public read tombstones" on public.song_tombstones for select using (true);

create policy "public read packs" on public.song_packs for select using (true);
create policy "admin write packs" on public.song_packs for all using (public.is_admin()) with check (public.is_admin());
create policy "public read pack items" on public.song_pack_items for select using (true);
create policy "admin write pack items" on public.song_pack_items for all using (public.is_admin()) with check (public.is_admin());

create policy "public read backgrounds" on public.backgrounds for select using (true);
create policy "admin write backgrounds" on public.backgrounds for all using (public.is_admin()) with check (public.is_admin());

-- Anyone may submit a request (insert only, always as 'pending'); only admins read/update.
create policy "anyone submits requests" on public.song_requests for insert
  with check (status = 'pending');
create policy "admin manage requests" on public.song_requests for all using (public.is_admin()) with check (public.is_admin());

-- Simple abuse guard: max 20 requests per 10 minutes globally (free tier friendly).
create or replace function public.limit_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.song_requests where created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many requests, please try again later';
  end if;
  return new;
end $$;

create trigger song_requests_limit before insert on public.song_requests
for each row execute function public.limit_requests();

-- ---------- storage bucket for backgrounds ----------
insert into storage.buckets (id, name, public) values ('backgrounds', 'backgrounds', true)
on conflict (id) do nothing;

create policy "public read backgrounds bucket" on storage.objects for select
  using (bucket_id = 'backgrounds');
create policy "admin write backgrounds bucket" on storage.objects for insert
  with check (bucket_id = 'backgrounds' and public.is_admin());
create policy "admin delete backgrounds bucket" on storage.objects for delete
  using (bucket_id = 'backgrounds' and public.is_admin());
