-- ============================================================
--  Make someone a Psalter admin (run in Supabase → SQL Editor)
-- ============================================================
--  1. The person must already have an account:
--     - created on the /admin page ("Create admin account"), or
--     - Supabase → Authentication → Users → Add user.
--  2. Change the email below to THEIR email, then click "Run".
--
--  SAMPLE: if your email were  pastor.mark@gmail.com  the line would be:
--     where email = 'pastor.mark@gmail.com'

insert into public.admins (user_id)
select id from auth.users
where email = 'you@example.com'          -- ← put the admin's email here
on conflict (user_id) do nothing;

-- Check it worked: this should list the admin's email.
select u.email as admin_email
from public.admins a
join auth.users u on u.id = a.user_id;
