-- Track whether and how many times a signed-in user has been presented the
-- product tour so it carries across devices (up to 3 views for signed-in accounts).
-- Backfills accounts that already have intro_seen_at recorded so they are not re-shown.
-- Existing profiles table grants and owner-only RLS policies apply automatically:
-- authenticated users can select and update only their own row; anon has no access.

alter table public.profiles
    add column if not exists intro_seen_at timestamptz,
    add column if not exists intro_view_count integer not null default 0
        check (intro_view_count >= 0);

update public.profiles
set intro_view_count = 3
where intro_seen_at is not null
  and intro_view_count = 0;
