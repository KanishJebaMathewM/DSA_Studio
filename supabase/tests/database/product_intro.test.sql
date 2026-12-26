begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(8);

select has_column(
    'public',
    'profiles',
    'product_intro_seen_at',
    'Profiles table stores product_intro_seen_at'
);

insert into auth.users (id, email)
values
    ('00000000-0000-4000-8000-0000000000a1', 'intro-a@example.test'),
    ('00000000-0000-4000-8000-0000000000a2', 'intro-b@example.test');

insert into public.profiles (id, username)
values
    ('00000000-0000-4000-8000-0000000000a1', 'intro_user_a'),
    ('00000000-0000-4000-8000-0000000000a2', 'intro_user_b');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-0000000000a1';

select is(
    (select product_intro_seen_at from public.profiles where id = auth.uid()),
    null::timestamptz,
    'New profiles start without a product intro seen timestamp'
);

with changed as (
    update public.profiles
    set product_intro_seen_at = '2026-12-26T12:00:00Z'
    where id = auth.uid()
      and product_intro_seen_at is null
    returning product_intro_seen_at
)
select is(
    (select count(*) from changed),
    1::bigint,
    'Authenticated user can record their own product intro timestamp'
);

with unchanged as (
    update public.profiles
    set product_intro_seen_at = '2026-12-27T12:00:00Z'
    where id = auth.uid()
      and product_intro_seen_at is null
    returning product_intro_seen_at
)
select is(
    (select count(*) from unchanged),
    0::bigint,
    'Null-guarded update preserves the earliest seen timestamp'
);

with other_update as (
    update public.profiles
    set product_intro_seen_at = '2026-12-28T12:00:00Z'
    where id = '00000000-0000-4000-8000-0000000000a2'
    returning id
)
select is(
    (select count(*) from other_update),
    0::bigint,
    'User A cannot update User B intro timestamp'
);

select is(
    (select count(*) from public.profiles where id = '00000000-0000-4000-8000-0000000000a2'),
    0::bigint,
    'User A cannot read User B intro timestamp'
);

set local role anon;
set local "request.jwt.claim.sub" = '';

select throws_ok(
    $$select product_intro_seen_at from public.profiles$$,
    '42501', null,
    'Anonymous visitors cannot read product_intro_seen_at'
);

select throws_ok(
    $$update public.profiles set product_intro_seen_at = now()$$,
    '42501', null,
    'Anonymous visitors cannot update product_intro_seen_at'
);

reset role;

select * from finish();

rollback;
