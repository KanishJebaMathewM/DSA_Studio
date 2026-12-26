begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(9);

insert into auth.users (id, email)
values
    ('00000000-0000-4000-8000-000000000011', 'intro-a@example.test'),
    ('00000000-0000-4000-8000-000000000012', 'intro-b@example.test');

select has_column(
    'public',
    'profiles',
    'intro_seen_at',
    'profiles.intro_seen_at column exists'
);

select has_column(
    'public',
    'profiles',
    'intro_view_count',
    'profiles.intro_view_count column exists'
);

insert into public.profiles (id, username)
values
    ('00000000-0000-4000-8000-000000000011', 'intro_user_a'),
    ('00000000-0000-4000-8000-000000000012', 'intro_user_b');

select is(
    (select intro_view_count from public.profiles where id = '00000000-0000-4000-8000-000000000011'),
    0,
    'intro_view_count defaults to 0 for new profiles'
);

-- Authenticate as User A.
set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000011';

with updated as (
    update public.profiles
    set intro_seen_at = '2026-12-25T10:00:00Z',
        intro_view_count = 1
    where id = auth.uid()
    returning intro_view_count
)
select is(
    (select count(*) from updated),
    1::bigint,
    'User A can update their own intro_seen_at and intro_view_count'
);

select is(
    (select intro_view_count from public.profiles where id = auth.uid()),
    1,
    'User A can read their own intro_view_count'
);

select throws_ok(
    $$update public.profiles set intro_view_count = -1 where id = auth.uid()$$,
    '23514',
    null,
    'negative intro_view_count values are rejected'
);

-- Switch to User B: cannot read or modify User A's intro fields.
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000012';

select is(
    (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000011'),
    0::bigint,
    'User B cannot read User A intro state'
);

with attempt as (
    update public.profiles
    set intro_view_count = 3
    where id = '00000000-0000-4000-8000-000000000011'
    returning id
)
select is(
    (select count(*) from attempt),
    0::bigint,
    'User B cannot update User A intro_view_count'
);

-- Anonymous visitor has no access to intro fields.
set local role anon;
set local "request.jwt.claim.sub" = '';

select throws_ok(
    $$select intro_seen_at, intro_view_count from public.profiles$$,
    '42501',
    null,
    'Anonymous visitor cannot read intro state'
);

reset role;

select * from finish();

rollback;
