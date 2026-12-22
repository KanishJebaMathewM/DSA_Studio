begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

-- Fixture: follower 1 has a profile; card owners 2 (published) and 4 (private)
-- have no profile row; card owner 3 has a profile; follower 5 has no profile row.
insert into auth.users (id, email) values
    ('00000000-0000-4000-8000-000000000151', 'legacy-follower@example.test'),
    ('00000000-0000-4000-8000-000000000152', 'legacy-owner-no-profile@example.test'),
    ('00000000-0000-4000-8000-000000000153', 'legacy-owner-profile@example.test'),
    ('00000000-0000-4000-8000-000000000154', 'legacy-private-owner@example.test'),
    ('00000000-0000-4000-8000-000000000155', 'legacy-follower-no-profile@example.test'),
    ('00000000-0000-4000-8000-000000000156', 'unrelated-account@example.test');

insert into public.profiles (id, username, display_name) values
    ('00000000-0000-4000-8000-000000000151', 'legacyfollower', 'Legacy Follower'),
    ('00000000-0000-4000-8000-000000000153', 'legacyowner', 'Legacy Owner');

insert into public.studio_cards (owner_id, slug, published, snapshot) values
    ('00000000-0000-4000-8000-000000000152', '10000000-0000-4000-8000-000000000152', true, '{}'),
    ('00000000-0000-4000-8000-000000000153', '10000000-0000-4000-8000-000000000153', true, '{}'),
    ('00000000-0000-4000-8000-000000000154', '10000000-0000-4000-8000-000000000154', false, '{}');

insert into public.studio_follows (follower, target) values
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000152'),
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000153'),
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000154'),
    ('00000000-0000-4000-8000-000000000155', '10000000-0000-4000-8000-000000000153');

-- Reproduce the state left behind by the original copy: only follows whose
-- target owner already had a profile row reached profile_follows.
insert into public.profile_follows (follower, target)
select f.follower, p.id
from public.studio_follows f
join public.studio_cards c on c.slug = f.target
join public.profiles p on p.id = c.owner_id;

create temporary table expected_pairs as
select f.follower, c.owner_id as target
from public.studio_follows f
join public.studio_cards c on c.slug = f.target
where f.follower::text like '00000000-0000-4000-8000-00000000015%';

create temporary table actual_pairs as
select follower, target from public.profile_follows where false;

grant select, insert, delete on expected_pairs, actual_pairs to public;

insert into actual_pairs
select follower, target from public.profile_follows
where follower::text like '00000000-0000-4000-8000-00000000015%';

select is(
    (select count(*) from expected_pairs),
    4::bigint,
    'The fixture has four legacy subscriptions'
);
select is(
    (select count(*) from actual_pairs),
    2::bigint,
    'The original copy drops follows whose card owner has no profile row'
);

-- Apply the repair migration, then apply it a second time.
-- (The migration statements are inlined because the test runner does not
-- resolve include paths relative to the repository root.)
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

delete from actual_pairs;
insert into actual_pairs
select follower, target from public.profile_follows
where follower::text like '00000000-0000-4000-8000-00000000015%';

select is_empty(
    $$select follower, target from expected_pairs
      except
      select follower, target from actual_pairs$$,
    'Every legacy follower-target pair is present after the repair'
);
select is_empty(
    $$select follower, target from actual_pairs
      except
      select follower, target from expected_pairs$$,
    'The repair does not invent follower-target pairs'
);
select is(
    (select count(*) from actual_pairs),
    4::bigint,
    'Running the repair twice does not duplicate follows'
);
select ok(
    exists(select from public.profile_follows
           where follower = '00000000-0000-4000-8000-000000000151'
             and target = '00000000-0000-4000-8000-000000000152'),
    'A follow of a published card whose owner had no profile is restored'
);
select ok(
    exists(select from public.profile_follows
           where follower = '00000000-0000-4000-8000-000000000151'
             and target = '00000000-0000-4000-8000-000000000154'),
    'A follow of a private card whose owner had no profile is restored'
);
select ok(
    exists(select from public.profiles where id = '00000000-0000-4000-8000-000000000152'),
    'The missing profile row of a followed card owner is backfilled'
);
select ok(
    exists(select from public.profiles where id = '00000000-0000-4000-8000-000000000154'),
    'The missing profile row of a private card owner is backfilled'
);
select ok(
    exists(select from public.profiles where id = '00000000-0000-4000-8000-000000000155'),
    'The missing profile row of a legacy follower is backfilled'
);
select is(
    (select username from public.profiles where id = '00000000-0000-4000-8000-000000000152'),
    null::text,
    'Backfilled profiles do not copy account metadata'
);
select is(
    (select display_name from public.profiles where id = '00000000-0000-4000-8000-000000000153'),
    'Legacy Owner',
    'Existing profile rows are left unchanged'
);
select is(
    (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000156'),
    0::bigint,
    'Accounts unrelated to legacy follows do not get a profile row'
);

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000151';
select is(
    (select count(*) from public.followed_profiles()
     where profile_id in (
        '00000000-0000-4000-8000-000000000152',
        '00000000-0000-4000-8000-000000000153',
        '00000000-0000-4000-8000-000000000154')),
    3::bigint,
    'The follower sees all three restored profiles in followed_profiles()'
);

reset role;
select * from finish();
rollback;
