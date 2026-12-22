-- Issue #153: preserve legacy card subscriptions whose target card owner had no
-- public.profiles row when 20261212180000_profile_page_and_follows.sql copied
-- studio_follows into profile_follows.
--
-- That copy joined studio_cards.owner_id through public.profiles, so a legacy
-- follow was silently dropped whenever the followed card owner had an account
-- and a card but had not initialized a profile yet. This migration repairs those
-- rows without rewriting the already-applied migration:
--   1. create the missing profile rows (id only, no account metadata) for card
--      owners and followers referenced by a legacy subscription;
--   2. copy every legacy subscription that is still missing from profile_follows;
--   3. fail loudly if any legacy subscription is still missing afterwards.
-- Both inserts are idempotent, so re-running the statements changes nothing.

-- Owners of followed cards need a profile row because profile_follows.target
-- references public.profiles(id). Followers are included so the repaired
-- relationships show up in follower lists, which join public.profiles.
insert into public.profiles (id)
select distinct referenced.user_id
from (
  select c.owner_id as user_id
  from public.studio_follows f
  join public.studio_cards c on c.slug = f.target
  union
  select f.follower as user_id
  from public.studio_follows f
  join public.studio_cards c on c.slug = f.target
) referenced
join auth.users u on u.id = referenced.user_id
where not exists (
  select from public.profiles p where p.id = referenced.user_id
)
on conflict (id) do nothing;

-- Carry over subscriptions to cards, including cards that have since gone private.
insert into public.profile_follows (follower, target)
select f.follower, c.owner_id
from public.studio_follows f
join public.studio_cards c on c.slug = f.target
join public.profiles p on p.id = c.owner_id
where f.follower <> c.owner_id
on conflict (follower, target) do nothing;

do $$
declare
  legacy_count bigint;
  missing_count bigint;
begin
  select count(*) into legacy_count
  from public.studio_follows f
  join public.studio_cards c on c.slug = f.target
  where f.follower <> c.owner_id;

  select count(*) into missing_count
  from public.studio_follows f
  join public.studio_cards c on c.slug = f.target
  where f.follower <> c.owner_id
    and not exists (
      select from public.profile_follows pf
      where pf.follower = f.follower and pf.target = c.owner_id
    );

  if missing_count > 0 then
    raise exception 'legacy follow repair incomplete: % of % legacy follows are missing from profile_follows',
      missing_count, legacy_count;
  end if;

  raise notice 'legacy follow repair verified: % legacy follows present in profile_follows', legacy_count;
end $$;
