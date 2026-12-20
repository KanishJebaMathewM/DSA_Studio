begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

insert into auth.users (id, email)
values (
    '00000000-0000-4000-8000-000000000074',
    'guest-import@example.com'
);

set local role authenticated;
set local "request.jwt.claim.sub" =
    '00000000-0000-4000-8000-000000000074';

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000001',
        'guest-import',
        'two-sum',
        '{"expected_cloud":null,"changes":{"notes":"Guest note"}}'
    )->>'applied',
    'true'::text,
    'Guest import creates missing progress'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000002',
        'guest-import',
        'two-sum',
        '{"expected_cloud":null,"changes":{"notes":"Stale note"}}'
    )->>'applied',
    'false'::text,
    'Guest import cannot overwrite an unexpected account record'
);

select is(
    (select notes from public.user_progress
     where problem_id = 'two-sum'),
    'Guest note'::text,
    'Rejected import preserves existing progress'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000003',
        'guest-import',
        'two-sum',
        '{"expected_cloud":{"completed":false,"bookmarked":false,"needs_revision":false,"notes":"Guest note","completed_at":null,"last_revised_at":null},"changes":{"notes":"Merged note"}}'
    )->>'applied',
    'true'::text,
    'Reviewed account snapshot permits explicit conflict resolution'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000002',
        'guest-import',
        'two-sum',
        '{"expected_cloud":null,"changes":{"notes":"Stale note"}}'
    )->>'applied',
    'false'::text,
    'Replayed rejected import retains its original outcome'
);

select throws_ok(
    $$update public.user_progress_operations
      set guest_import_applied = true$$,
    '42501',
    null::text,
    'Authenticated users cannot modify recorded import outcomes'
);

select throws_ok(
    $$insert into public.user_progress_operations
      (user_id, operation_id, request_hash)
      values (
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000004',
        decode('abcd', 'hex')
      )$$,
    '42501',
    null::text,
    'Authenticated users cannot forge operation ledger entries'
);


select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000005',
        'patch',
        'two-sum',
        '{"whiteboard":"[{\"tool\":\"pen\",\"color\":\"#111827\",\"size\":3,\"points\":[[100,200]]}]"}'
    )->>'whiteboard',
    '[{"tool":"pen","color":"#111827","size":3,"points":[[100,200]]}]',
    'Ordinary progress operations support whiteboards'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000006',
        'guest-import',
        'two-sum',
        '{"expected_cloud":{"completed":false,"bookmarked":false,"needs_revision":false,"notes":"Merged note","completed_at":null,"last_revised_at":null},"changes":{"notes":"Stale import"}}'
    )->>'applied',
    'false',
    'Guard rejects stale snapshots when an account drawing exists'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000007',
        'guest-import',
        'two-sum',
        '{"expected_cloud":{"completed":false,"bookmarked":false,"needs_revision":false,"notes":"Merged note","whiteboard":"[{\"tool\":\"pen\",\"color\":\"#111827\",\"size\":3,\"points\":[[100,200]]}]","completed_at":null,"last_revised_at":null},"changes":{"whiteboard":"[{\"tool\":\"pen\",\"color\":\"#1d4ed8\",\"size\":3,\"points\":[[200,300]]}]"}}'
    )->>'applied',
    'true',
    'Guard permits an explicitly reviewed whiteboard update'
);

select is(
    (select whiteboard from public.user_progress
     where problem_id = 'two-sum'),
    '[{"tool":"pen","color":"#1d4ed8","size":3,"points":[[200,300]]}]',
    'Explicit guest drawing update is persisted'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000008',
        'patch',
        'two-sum',
        '{"notes":"Ordinary account edit"}'
    )->>'whiteboard',
    '[{"tool":"pen","color":"#1d4ed8","size":3,"points":[[200,300]]}]',
    'Ordinary note edits preserve existing drawings'
);

select is(
    public.apply_user_progress_operation(
        '00000000-0000-4000-8000-000000000074',
        '40000000-0000-4000-8000-000000000009',
        'guest-import',
        'guest-drawing',
        '{"expected_cloud":null,"changes":{"whiteboard":"[{\"tool\":\"pen\",\"color\":\"#111827\",\"size\":3,\"points\":[[100,200]]}]"}}'
    )->'record'->>'whiteboard',
    '[{"tool":"pen","color":"#111827","size":3,"points":[[100,200]]}]',
    'Guarded import supports drawing-only guest progress'
);

reset role;
select * from finish();
rollback;
