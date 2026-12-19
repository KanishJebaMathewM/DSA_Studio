
begin;

create extension if not exists pgtap
with schema extensions;

set local search_path = public, extensions;

select plan(28);

-- ==========================================
-- TEST FIXTURES
-- ==========================================

insert into auth.users (id, email)
values
(
    '00000000-0000-4000-8000-000000000064',
    'progress-user-a@example.com'
),
(
    '00000000-0000-4000-8000-000000000065',
    'progress-user-b@example.com'
);

-- ==========================================
-- SCHEMA VERIFICATION
-- ==========================================

-- Test 1: Table exists.

select has_table(
    'public',
    'user_progress',
    'User progress table exists'
);

-- Test 2: RLS is enabled.

select ok(
    (
        select rowsecurity
        from pg_tables
        where schemaname = 'public'
        and tablename = 'user_progress'
    ),
    'RLS is enabled on user_progress'
);

-- ==========================================
-- AUTHENTICATED USER A
-- ==========================================

set local role authenticated;

set local "request.jwt.claim.sub" =
    '00000000-0000-4000-8000-000000000064';

-- Test 3: Insert own progress.

select lives_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id,
        updated_at
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        'test-two-sum',
        '2000-01-01T00:00:00Z'
    )
    $$,
    'User A can insert own progress'
);

-- Test 4: Default field values.

select ok(
    (
        select
            completed = false
            and bookmarked = false
            and needs_revision = false
            and notes = ''
            and completed_at is null
            and last_revised_at is null
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    'Progress fields have correct defaults'
);

-- Test 5: Update own progress.

select lives_ok(
    $$
    update public.user_progress
    set
        completed = true,
        bookmarked = true,
        needs_revision = true,
        notes = 'Review hash map approach',
        completed_at = now()
    where problem_id = 'test-two-sum'
    $$,
    'User A can update own progress'
);

-- Test 6: Timestamp trigger.

select is(
    (
        select updated_at
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    now(),
    'Update automatically refreshes updated_at'
);

-- Test 7: Read own updated progress.

select ok(
    (
        select
            completed
            and bookmarked
            and needs_revision
            and notes = 'Review hash map approach'
            and completed_at is not null
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    'User A can read updated progress'
);

-- Test 8: Prevent duplicate progress.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        'test-two-sum'
    )
    $$,
    '23505',
    null::text,
    'Duplicate user and problem pair is rejected'
);

-- Test 9: Prevent blank problem IDs.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        '   '
    )
    $$,
    '23514',
    null::text,
    'Blank problem ID is rejected'
);
-- Reject tab-only problem IDs.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        E'\t\t'
    )
    $$,
    '23514',
    null::text,
    'Tab-only problem ID is rejected'
);

-- Reject mixed whitespace problem IDs.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        E' \t\n\r '
    )
    $$,
    '23514',
    null::text,
    'Mixed whitespace problem ID is rejected'
);

-- Reject Unicode whitespace problem IDs.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        U&'\00A0\2003\FEFF'
    )
    $$,
    '23514',
    null::text,
    'Unicode whitespace problem ID is rejected'
);
-- Test 10: Prevent inserting another user's data.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000065',
        'forged-progress'
    )
    $$,
    '42501',
    null::text,
    'User A cannot create progress for User B'
);

-- Test 11: Prevent ownership transfer.

select throws_ok(
    $$
    update public.user_progress
    set user_id =
        '00000000-0000-4000-8000-000000000065'
    where problem_id = 'test-two-sum'
    $$,
    '42501',
    null::text,
    'User A cannot transfer progress ownership'
);

-- ==========================================
-- AUTHENTICATED USER B
-- ==========================================

set local "request.jwt.claim.sub" =
    '00000000-0000-4000-8000-000000000065';

-- Test 12: User B cannot read User A's data.

select is(
    (
        select count(*)
        from public.user_progress
        where user_id =
            '00000000-0000-4000-8000-000000000064'
    ),
    0::bigint,
    'User B cannot read User A progress'
);

-- Test 13: Attempt unauthorized update.

select lives_ok(
    $$
    update public.user_progress
    set notes = 'Unauthorized modification'
    where user_id =
        '00000000-0000-4000-8000-000000000064'
    $$,
    'Cross-user update completes without visible rows'
);

-- Test 14: Attempt unauthorized deletion.

select lives_ok(
    $$
    delete from public.user_progress
    where user_id =
        '00000000-0000-4000-8000-000000000064'
    $$,
    'Cross-user delete completes without visible rows'
);

-- Test 15: Different users can track same problem.

select lives_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id,
        notes
    )
    values (
        '00000000-0000-4000-8000-000000000065',
        'test-two-sum',
        'User B personal notes'
    )
    $$,
    'User B can independently track the same problem'
);

-- Test 16: User B reads personal notes.

select is(
    (
        select notes
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    'User B personal notes'::text,
    'User B can read own notes'
);

-- Test 17: Only own progress is visible.

select is(
    (
        select count(*)
        from public.user_progress
    ),
    1::bigint,
    'User B can only enumerate personal progress'
);

-- ==========================================
-- ANONYMOUS USER
-- ==========================================

reset role;

set local role anon;

set local "request.jwt.claim.sub" = '';

-- Test 18: Anonymous SELECT denied.

select throws_ok(
    $$ select * from public.user_progress $$,
    '42501',
    null::text,
    'Anonymous users cannot read cloud progress'
);

-- Test 19: Anonymous INSERT denied.

select throws_ok(
    $$
    insert into public.user_progress (
        user_id,
        problem_id
    )
    values (
        '00000000-0000-4000-8000-000000000064',
        'anonymous-problem'
    )
    $$,
    '42501',
    null::text,
    'Anonymous users cannot insert cloud progress'
);

-- Test 20: Anonymous UPDATE denied.

select throws_ok(
    $$
    update public.user_progress
    set completed = false
    $$,
    '42501',
    null::text,
    'Anonymous users cannot update cloud progress'
);

-- Test 21: Anonymous DELETE denied.

select throws_ok(
    $$ delete from public.user_progress $$,
    '42501',
    null::text,
    'Anonymous users cannot delete cloud progress'
);

-- ==========================================
-- VERIFY DATA INTEGRITY
-- ==========================================

reset role;

set local role authenticated;

set local "request.jwt.claim.sub" =
    '00000000-0000-4000-8000-000000000064';

-- Test 22: User A data remains unchanged.

select ok(
    (
        select
            completed
            and bookmarked
            and needs_revision
            and notes = 'Review hash map approach'
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    'Cross-user attempts did not modify or delete data'
);

-- Test 23: Delete own progress.

select lives_ok(
    $$
    delete from public.user_progress
    where user_id =
        '00000000-0000-4000-8000-000000000064'
    $$,
    'User A can reset own progress'
);

-- Test 24: User A progress removed.

select is(
    (
        select count(*)
        from public.user_progress
    ),
    0::bigint,
    'User A progress has been removed'
);

-- Test 25: User B remains unaffected.

set local "request.jwt.claim.sub" =
    '00000000-0000-4000-8000-000000000065';

select is(
    (
        select notes
        from public.user_progress
        where problem_id = 'test-two-sum'
    ),
    'User B personal notes'::text,
    'Resetting User A progress does not affect User B'
);

-- ==========================================
-- CLEANUP
-- ==========================================

reset role;

select * from finish();

rollback;
