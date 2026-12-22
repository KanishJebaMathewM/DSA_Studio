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
\i supabase/migrations/20261222133000_restore_legacy_profile_follows.sql
\i supabase/migrations/20261222133000_restore_legacy_profile_follows.sql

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
