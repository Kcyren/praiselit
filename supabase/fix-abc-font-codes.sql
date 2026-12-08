-- One-off fix: 41 hymn verses from the Open Hymnal import start with "$1D$2" (an ABC font code
-- around a "D" doxology marker). Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again (it only touches rows that still have the code). Devices pick up the clean
-- text at their next sync, because updated_at changes. The app also hides the code already.

update public.songs
set body = regexp_replace(body, '\$[0-9][^[:space:]$\[\]]{0,4}\$[0-9][ \t]*', '', 'g'),
    updated_at = now()
where body ~ '\$[0-9][^[:space:]$\[\]]{0,4}\$[0-9]';

-- Check: should be 0.
select count(*) as still_broken from public.songs where body ~ '\$[0-9][^[:space:]$\[\]]{0,4}\$[0-9]';
