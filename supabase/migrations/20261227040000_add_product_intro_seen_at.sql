-- Track whether a signed-in user has already seen the one-time product showcase.
-- Covered by existing profiles_select_own and profiles_update_own RLS policies;
-- public profile views and RPCs do not select this column.
alter table public.profiles
    add column if not exists product_intro_seen_at timestamptz;
