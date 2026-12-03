-- Rights verification for every official song: never assume a hymn is public domain.
alter table public.songs
  add column if not exists rights_status text not null default 'unverified'
    check (rights_status in ('unverified', 'public_domain', 'permission', 'link_only')),
  add column if not exists rights_note text,          -- e.g. "Words 1779 (Newton); tune NEW BRITAIN 1829; our chord chart is original"
  add column if not exists permission_from text,      -- who granted permission (writer / publisher), when applicable
  add column if not exists verified_by text,
  add column if not exists verified_at timestamptz;

-- Only verified songs are visible to the public.
drop policy if exists "public read published songs" on public.songs;
create policy "public read published songs" on public.songs for select
  using ((status = 'published' and rights_status <> 'unverified') or public.is_admin());

-- Seeded hymns were researched as public domain.
update public.songs set rights_status = 'public_domain', verified_by = 'seed', verified_at = now()
where copyright = 'Public Domain' and rights_status = 'unverified';
