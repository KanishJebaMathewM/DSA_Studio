begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

-- Fixture: follower 1 has a profile; card owners 2 (published) and 4 (private)
-- have no profile row; card owner 3 has a profile; follower 5 has no profile
-- row; owner 7 has a profile and was intentionally unfollowed after the copy.
insert into auth.users (id, email, raw_user_meta_data) values
    ('00000000-0000-4000-8000-000000000151', 'legacy-follower@example.test', '{}'::jsonb),
    (
        '00000000-0000-4000-8000-000000000152',
        'legacy-owner-no-profile@example.test',
        '{"user_name":"skippedowner","full_name":"Skipped Owner","avatar_url":"https://example.test/skipped.png"}'::jsonb
    ),
    ('00000000-0000-4000-8000-000000000153', 'legacy-owner-profile@example.test', '{}'::jsonb),
    (
        '00000000-0000-4000-8000-000000000154',
        'legacy-private-owner@example.test',
        '{"preferred_username":"privateowner","name":"Private Owner","picture":"https://example.test/private.png"}'::jsonb
    ),
    ('00000000-0000-4000-8000-000000000155', 'legacy-follower-no-profile@example.test', '{}'::jsonb),
    ('00000000-0000-4000-8000-000000000156', 'unrelated-account@example.test', '{}'::jsonb),
    ('00000000-0000-4000-8000-000000000157', 'legacy-owner-unfollowed@example.test', '{}'::jsonb);

insert into public.profiles (id, username, display_name) values
    ('00000000-0000-4000-8000-000000000151', 'legacyfollower', 'Legacy Follower'),
    ('00000000-0000-4000-8000-000000000153', 'legacyowner', 'Legacy Owner'),
    ('00000000-0000-4000-8000-000000000157', 'unfollowedowner', 'Unfollowed Owner');

insert into public.studio_cards (owner_id, slug, published, snapshot) values
    ('00000000-0000-4000-8000-000000000152', '10000000-0000-4000-8000-000000000152', true, '{}'),
    ('00000000-0000-4000-8000-000000000153', '10000000-0000-4000-8000-000000000153', true, '{}'),
    ('00000000-0000-4000-8000-000000000154', '10000000-0000-4000-8000-000000000154', false, '{}'),
    ('00000000-0000-4000-8000-000000000157', '10000000-0000-4000-8000-000000000157', true, '{}');

insert into public.studio_follows (follower, target) values
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000152'),
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000153'),
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000154'),
    ('00000000-0000-4000-8000-000000000155', '10000000-0000-4000-8000-000000000153'),
    ('00000000-0000-4000-8000-000000000151', '10000000-0000-4000-8000-000000000157');

-- Reproduce the state left behind by the original copy: only follows whose
-- target owner already had a profile row reached profile_follows.
insert into public.profile_follows (follower, target)
select f.follower, p.id
from public.studio_follows f
join public.studio_cards c on c.slug = f.target
join public.profiles p on p.id = c.owner_id;

-- An intentional unfollow after the original migration deletes only the
-- profile edge. The legacy studio_follows row remains.
delete from public.profile_follows
where follower = '00000000-0000-4000-8000-000000000151'
  and target = '00000000-0000-4000-8000-000000000157';

select is(
    (
        select count(*)
        from public.studio_follows f
        where f.follower::text like '00000000-0000-4000-8000-00000000015%'
    ),
    5::bigint,
    'The fixture has five legacy subscriptions'
);
select is(
    (
        select count(*)
        from public.profile_follows
        where follower::text like '00000000-0000-4000-8000-00000000015%'
    ),
    2::bigint,
    'The original copy keeps follows whose card owner already had a profile'
);
select ok(
    not exists (
        select from public.profiles
        where id = '00000000-0000-4000-8000-000000000152'
    ),
    'A followed published-card owner can still lack a profile before the repair'
);
select ok(
    not exists (
        select from public.profile_follows
        where follower = '00000000-0000-4000-8000-000000000151'
          and target = '00000000-0000-4000-8000-000000000157'
    ),
    'An intentional unfollow is absent from profile_follows before the repair'
);

-- Apply the actual repair migration, then apply it a second time.
\ir ../../migrations/20261222133000_restore_legacy_profile_follows.sql
\ir ../../migrations/20261222133000_restore_legacy_profile_follows.sql

select ok(
    exists (
        select from public.profile_follows
        where follower = '00000000-0000-4000-8000-000000000151'
          and target = '00000000-0000-4000-8000-000000000152'
    ),
    'A demonstrably skipped follow of a published card is restored'
);
select ok(
    exists (
        select from public.profile_follows
        where follower = '00000000-0000-4000-8000-000000000151'
          and target = '00000000-0000-4000-8000-000000000154'
    ),
    'A demonstrably skipped follow of a private card is restored'
);
select ok(
    exists (
        select from public.profile_follows
        where follower = '00000000-0000-4000-8000-000000000151'
          and target = '00000000-0000-4000-8000-000000000153'
    ),
    'A follow copied by the original migration stays in place'
);
select ok(
    not exists (
        select from public.profile_follows
        where follower = '00000000-0000-4000-8000-000000000151'
          and target = '00000000-0000-4000-8000-000000000157'
    ),
    'An intentional unfollow stays removed after the repair'
);
select is(
    (
        select count(*)
        from public.profile_follows
        where follower::text like '00000000-0000-4000-8000-00000000015%'
    ),
    4::bigint,
    'Running the repair twice restores skipped follows without duplicating rows'
);
select is(
    (
        select username || ',' || display_name || ',' || avatar_url
        from public.profiles
        where id = '00000000-0000-4000-8000-000000000152'
    ),
    'skippedowner,Skipped Owner,https://example.test/skipped.png',
    'A backfilled owner profile copies login metadata instead of an id-only row'
);
select is(
    (
        select username || ',' || display_name || ',' || avatar_url
        from public.profiles
        where id = '00000000-0000-4000-8000-000000000154'
    ),
    'privateowner,Private Owner,https://example.test/private.png',
    'A private-card owner profile copies the alternate metadata keys'
);
select is(
    (select display_name from public.profiles where id = '00000000-0000-4000-8000-000000000153'),
    'Legacy Owner',
    'Existing profile rows are left unchanged'
);
select is(
    (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000155'),
    0::bigint,
    'A legacy follower without a profile does not receive a public profile'
);
select is(
    (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000156'),
    0::bigint,
    'Accounts unrelated to skipped follows do not get a profile row'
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
    'The follower sees restored and previously copied profiles in followed_profiles()'
);
select ok(
    not exists (
        select from public.followed_profiles()
        where profile_id = '00000000-0000-4000-8000-000000000157'
    ),
    'The follower does not see the intentionally unfollowed profile'
);

reset role;
select * from finish();
rollback;
