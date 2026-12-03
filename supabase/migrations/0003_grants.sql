-- Table privileges for the API roles.
-- Newer Supabase projects don't auto-grant privileges on tables created in SQL.
-- These grants only open the door; Row Level Security (0001/0002) still decides
-- which rows each role can read or change (public: read verified songs + submit
-- requests; admins: everything).

grant usage on schema public to anon, authenticated;

-- Public read-only content
grant select on public.artists, public.songs, public.song_tombstones,
                public.song_packs, public.song_pack_items, public.backgrounds
  to anon, authenticated;

-- Anyone may submit a song request (RLS forces status = 'pending')
grant insert on public.song_requests to anon, authenticated;

-- Signed-in users: RLS limits every write to rows in public.admins
grant select, insert, update, delete on public.artists, public.songs, public.song_packs,
                public.song_pack_items, public.backgrounds, public.song_requests
  to authenticated;
grant select on public.admins to authenticated;

-- Helper used by the admin site and by RLS policies
grant execute on function public.is_admin() to anon, authenticated;
