-- Issue #153: preserve legacy card subscriptions whose target card owner had no
-- public.profiles row when 20261212180000_profile_page_and_follows.sql copied
-- studio_follows into profile_follows.
--
-- That copy joined studio_cards.owner_id through public.profiles, so a legacy
-- follow was silently dropped whenever the followed card owner had an account
-- and a card but had not initialized a profile yet. This forward repair leaves
-- the already-applied migration unchanged.
--
-- A missing profile_follows row is not enough to restore a pair. After the
-- original copy, unfollowing deletes only the profile edge and leaves
-- studio_follows in place, so replaying every missing legacy pair would
-- resurrect intentional unfollows. A pair is demonstrably skipped only when
-- the target owner still has no profile: the original copy required that
-- profile row, and profile_follows.target references public.profiles(id), so
-- that owner could never have received a copied or later profile follow.
-- Missing pairs whose target already has a profile are left unchanged.
--
-- The repair then:
--   1. records those skipped follower-target pairs;
--   2. creates profile rows only for the skipped card owners, copying the same
--      account metadata fields used at login rather than inserting id-only
--      public profiles;
--   3. inserts the skipped follows;
--   4. fails loudly if any recorded skipped pair is still missing.
-- Followers and unrelated accounts do not receive new profile rows. Re-running
-- the migration is a no-op once those owners have profiles.

do $$
declare
  skipped_count bigint;
  missing_count bigint;
begin
  drop table if exists pg_temp.skipped_legacy_profile_follows;

  create temporary table skipped_legacy_profile_follows (
    follower uuid not null,
    target uuid not null,
    primary key (follower, target)
  ) on commit drop;

  insert into skipped_legacy_profile_follows (follower, target)
  select distinct f.follower, c.owner_id
  from public.studio_follows f
  join public.studio_cards c on c.slug = f.target
  join auth.users owner_account on owner_account.id = c.owner_id
  join auth.users follower_account on follower_account.id = f.follower
  where f.follower <> c.owner_id
    and not exists (
      select 1
      from public.profiles p
      where p.id = c.owner_id
    );

  -- Owners of skipped follows need a profile because profile_follows.target
  -- references public.profiles(id). Populate username, display_name, and
  -- avatar_url from auth metadata using the same keys as login initialization.
  -- Leave username null when it would collide so the unique constraint cannot
  -- abort the repair.
  insert into public.profiles (id, username, display_name, avatar_url)
  select
    candidate.id,
    case
      when candidate.username is not null
       and not exists (
         select 1
         from public.profiles existing
         where existing.username = candidate.username
       )
       and not exists (
         select 1
         from skipped_legacy_profile_follows other_skip
         join auth.users other_user on other_user.id = other_skip.target
         where other_skip.target <> candidate.id
           and nullif(
             btrim(coalesce(
               other_user.raw_user_meta_data ->> 'user_name',
               other_user.raw_user_meta_data ->> 'preferred_username',
               ''
             )),
             ''
           ) = candidate.username
       )
      then candidate.username
      else null
    end,
    candidate.display_name,
    candidate.avatar_url
  from (
    select distinct
      u.id,
      nullif(
        btrim(coalesce(
          u.raw_user_meta_data ->> 'user_name',
          u.raw_user_meta_data ->> 'preferred_username',
          ''
        )),
        ''
      ) as username,
      coalesce(
        nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
        nullif(btrim(coalesce(u.raw_user_meta_data ->> 'name', '')), ''),
        nullif(
          btrim(coalesce(
            u.raw_user_meta_data ->> 'user_name',
            u.raw_user_meta_data ->> 'preferred_username',
            ''
          )),
          ''
        )
      ) as display_name,
      coalesce(
        nullif(btrim(coalesce(u.raw_user_meta_data ->> 'avatar_url', '')), ''),
        nullif(btrim(coalesce(u.raw_user_meta_data ->> 'picture', '')), '')
      ) as avatar_url
    from skipped_legacy_profile_follows s
    join auth.users u on u.id = s.target
  ) candidate
  where not exists (
    select 1
    from public.profiles p
    where p.id = candidate.id
  )
  on conflict (id) do nothing;

  insert into public.profile_follows (follower, target)
  select s.follower, s.target
  from skipped_legacy_profile_follows s
  join public.profiles p on p.id = s.target
  on conflict (follower, target) do nothing;

  select count(*) into skipped_count
  from skipped_legacy_profile_follows;

  select count(*) into missing_count
  from skipped_legacy_profile_follows s
  where not exists (
    select 1
    from public.profile_follows pf
    where pf.follower = s.follower
      and pf.target = s.target
  );

  if missing_count > 0 then
    raise exception
      'legacy follow repair incomplete: % of % skipped legacy follows are missing from profile_follows',
      missing_count, skipped_count;
  end if;

  raise notice
    'legacy follow repair verified: % skipped legacy follows present in profile_follows',
    skipped_count;
end $$;
