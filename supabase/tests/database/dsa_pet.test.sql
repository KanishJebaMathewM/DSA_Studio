begin;

create extension if not exists pgtap
with schema extensions;

set local search_path = public, extensions;

select plan(37);

insert into auth.users (id, email)
values
    ('00000000-0000-4000-8000-000000000101', 'pet-a@example.com'),
    ('00000000-0000-4000-8000-000000000102', 'pet-b@example.com');

-- Schema, RLS, and legacy signature removal.
select has_table('public', 'dsa_problem_catalog', 'dsa_problem_catalog table exists');
select has_table('public', 'user_pet_state', 'user_pet_state table exists');
select has_table('public', 'user_pet_xp_awards', 'user_pet_xp_awards table exists');

select ok(
    (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'dsa_problem_catalog'),
    'dsa_problem_catalog has RLS enabled'
);
select ok(
    (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'user_pet_state'),
    'user_pet_state has RLS enabled'
);
select ok(
    (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'user_pet_xp_awards'),
    'user_pet_xp_awards has RLS enabled'
);

select ok(
    to_regprocedure('public.sync_user_pet_state(uuid,text[])') is null,
    'Legacy 2-arg sync_user_pet_state accepting caller-supplied IDs does not exist'
);

insert into public.user_progress (user_id, problem_id, completed, completed_at)
values
    ('00000000-0000-4000-8000-000000000101', 'two-sum', true, '2026-12-10T10:00:00Z'),
    ('00000000-0000-4000-8000-000000000101', 'flood-fill', false, null),
    ('00000000-0000-4000-8000-000000000101', 'bogus-id', true, '2026-12-10T11:00:00Z');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

-- Direct catalog reads/writes are blocked for authenticated users.
select throws_ok(
    $$select problem_id from public.dsa_problem_catalog limit 1$$,
    '42501',
    null::text,
    'Authenticated users cannot read dsa_problem_catalog directly'
);

select throws_ok(
    $$insert into public.dsa_problem_catalog (problem_id) values ('bogus-id')$$,
    '42501',
    null::text,
    'Authenticated users cannot insert fabricated IDs into dsa_problem_catalog'
);

-- Awards XP strictly for completed problems present in the database-owned catalog.
select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    10,
    'Awards 10 XP only for completed catalog problem and ignores bogus-id'
);

-- Re-sync must not double award XP.
select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    10,
    'Repeated sync does not award duplicate XP'
);

select is(
    jsonb_array_length(
        public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->'newly_awarded_ids'
    ),
    0,
    'Repeated sync reports zero newly awarded IDs'
);

-- Direct RPC attempt with caller-supplied fabricated list fails.
select throws_ok(
    $$select public.sync_user_pet_state('00000000-0000-4000-8000-000000000101', array['bogus-id'])$$,
    '42883',
    null::text,
    'Direct RPC call passing caller-supplied problem IDs is rejected'
);

-- Direct client mutations must be denied.
select throws_ok(
    $$update public.user_pet_state set xp = 9999 where user_id = '00000000-0000-4000-8000-000000000101'$$,
    '42501',
    null::text,
    'Authenticated users cannot directly mutate xp'
);

select throws_ok(
    $$insert into public.user_pet_xp_awards (user_id, problem_id, xp_awarded, solved_at)
      values ('00000000-0000-4000-8000-000000000101', 'number-of-islands', 100, now())$$,
    '42501',
    null::text,
    'Authenticated users cannot forge XP award rows'
);

-- Cosmetic validation and lock enforcement.
select throws_ok(
    $$select public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'grad-cap')$$,
    '42501',
    null::text,
    'Cannot equip a cosmetic that is not unlocked'
);

select throws_ok(
    $$select public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'wings')$$,
    '22023',
    null::text,
    'Cannot equip an invalid cosmetic identifier'
);

select throws_ok(
    $$select public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'sparkle-burst')$$,
    '22023',
    null::text,
    'Cannot equip non-equippable sparkle-burst effect'
);

-- Cross-user RPC access must fail.
select throws_ok(
    $$select public.sync_user_pet_state('00000000-0000-4000-8000-000000000102')$$,
    '42501',
    null::text,
    'User A cannot sync User B pet state'
);

select throws_ok(
    $$select public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000102', 'none')$$,
    '42501',
    null::text,
    'User A cannot update User B cosmetic'
);

reset role;
-- Unchecking and re-checking a previously rewarded problem must not change XP.
update public.user_progress
set completed = false, completed_at = null
where user_id = '00000000-0000-4000-8000-000000000101' and problem_id = 'two-sum';

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    10,
    'Unchecking a problem never removes XP'
);

reset role;
update public.user_progress
set completed = true, completed_at = '2026-12-12T10:00:00Z'
where user_id = '00000000-0000-4000-8000-000000000101' and problem_id = 'two-sum';

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    10,
    'Re-checking a previously rewarded problem does not award duplicate XP'
);

-- Future-dated completed_at is clamped safely to now().
reset role;
insert into public.user_progress (user_id, problem_id, completed, completed_at)
values ('00000000-0000-4000-8000-000000000101', 'number-of-islands', true, '2099-01-01T00:00:00Z');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    20,
    'Future-dated completed_at still awards XP once'
);

select ok(
    (
        select
            isfinite(s.last_solved_at)
            and s.last_solved_at <= now()
            and isfinite(a.solved_at)
            and a.solved_at <= now()
        from public.user_pet_state as s
        join public.user_pet_xp_awards as a
          on a.user_id = s.user_id
        where s.user_id = '00000000-0000-4000-8000-000000000101'
          and a.problem_id = 'number-of-islands'
    ),
    'Future-dated completed_at is clamped to finite <= now() in award and state'
);

-- Non-finite completed_at is rejected by user_progress_completed_at_finite;
-- NULL completed_at awards XP once and falls back to finite now().
reset role;
select throws_ok(
    $$insert into public.user_progress (user_id, problem_id, completed, completed_at)
      values ('00000000-0000-4000-8000-000000000101', 'max-area-of-island', true, 'infinity')$$,
    '23514',
    null::text,
    'user_progress rejects non-finite completed_at via user_progress_completed_at_finite'
);

insert into public.user_progress (user_id, problem_id, completed, completed_at)
values ('00000000-0000-4000-8000-000000000101', 'max-area-of-island', true, null);

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

select is(
    (public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')->>'xp')::integer,
    30,
    'NULL completed_at still awards XP once'
);

select ok(
    (
        select
            isfinite(s.last_solved_at)
            and s.last_solved_at <= now()
            and isfinite(a.solved_at)
            and a.solved_at <= now()
        from public.user_pet_state as s
        join public.user_pet_xp_awards as a
          on a.user_id = s.user_id
        where s.user_id = '00000000-0000-4000-8000-000000000101'
          and a.problem_id = 'max-area-of-island'
    ),
    'NULL completed_at falls back to finite <= now() in award and state'
);

-- Unlock milestones up to 520 XP and verify valid cosmetic equip & clear.
reset role;
insert into public.user_progress (user_id, problem_id, completed, completed_at)
select
    '00000000-0000-4000-8000-000000000101',
    c.problem_id,
    true,
    '2026-12-15T10:00:00Z'
from public.dsa_problem_catalog as c
where c.problem_id not in ('two-sum', 'flood-fill', 'number-of-islands', 'max-area-of-island')
order by c.problem_id
limit 49;

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000101';

select is(
    (
        select jsonb_build_object(
            'xp', (r->>'xp')::integer,
            'unlocked', r->'unlocked_cosmetics'
        )
        from (select public.sync_user_pet_state('00000000-0000-4000-8000-000000000101') as r) s
    ),
    '{"xp": 520, "unlocked": ["star-pin", "grad-cap", "sparkle-burst"]}'::jsonb,
    '52 completed catalog problems grant 520 XP and unlock all three cosmetics'
);

select is(
    public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'star-pin')->>'equipped_cosmetic',
    'star-pin',
    'Can equip star-pin once unlocked'
);

select is(
    public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'none')->>'equipped_cosmetic',
    'none',
    'Can clear equipped cosmetic with none'
);

-- User B cannot see User A pet rows.
set local "request.jwt.claim.sub" = '00000000-0000-4000-8000-000000000102';

select is(
    (select count(*) from public.user_pet_state),
    0::bigint,
    'User B cannot read User A pet state'
);

select is(
    (select count(*) from public.user_pet_xp_awards),
    0::bigint,
    'User B cannot read User A XP awards'
);

-- Anonymous users cannot read tables or invoke pet RPCs.
reset role;
set local role anon;
set local "request.jwt.claim.sub" = '';

select throws_ok(
    $$select user_id from public.user_pet_state limit 1$$,
    '42501',
    null::text,
    'Anonymous users cannot read user_pet_state'
);

select throws_ok(
    $$select problem_id from public.user_pet_xp_awards limit 1$$,
    '42501',
    null::text,
    'Anonymous users cannot read user_pet_xp_awards'
);

select throws_ok(
    $$select problem_id from public.dsa_problem_catalog limit 1$$,
    '42501',
    null::text,
    'Anonymous users cannot read dsa_problem_catalog'
);

select throws_ok(
    $$select public.sync_user_pet_state('00000000-0000-4000-8000-000000000101')$$,
    '42501',
    null::text,
    'Anonymous users cannot sync pet state'
);

select throws_ok(
    $$select public.set_user_pet_cosmetic('00000000-0000-4000-8000-000000000101', 'none')$$,
    '42501',
    null::text,
    'Anonymous users cannot update cosmetics'
);

select * from finish();

rollback;
