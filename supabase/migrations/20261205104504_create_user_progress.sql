
-- Issue #64: Authenticated user progress synchronization.

-- 1. Create user progress table.

create table public.user_progress (
    user_id uuid not null
        references auth.users(id) on delete cascade,

    problem_id text not null
        check (length(btrim(problem_id)) > 0),

    completed boolean not null default false,

    bookmarked boolean not null default false,

    needs_revision boolean not null default false,

    notes text not null default '',

    completed_at timestamptz,

    last_revised_at timestamptz,

    created_at timestamptz not null default now(),

    updated_at timestamptz not null default now(),

    primary key (user_id, problem_id)
);

-- 2. Maintain updated_at automatically.

create trigger user_progress_set_updated_at
before update on public.user_progress
for each row
execute function public.set_updated_at();

-- 3. Enable Row-Level Security.

alter table public.user_progress
enable row level security;

-- 4. Restrict default permissions.

revoke all on table public.user_progress
from public, anon, authenticated;

grant select, insert, update, delete
on table public.user_progress
to authenticated;

-- 5. Allow users to read their own progress.

create policy user_progress_select_own
on public.user_progress
for select
to authenticated
using (
    (select auth.uid()) = user_id
);

-- 6. Allow users to insert their own progress.

create policy user_progress_insert_own
on public.user_progress
for insert
to authenticated
with check (
    (select auth.uid()) = user_id
);

-- 7. Allow users to update their own progress.

create policy user_progress_update_own
on public.user_progress
for update
to authenticated
using (
    (select auth.uid()) = user_id
)
with check (
    (select auth.uid()) = user_id
);

-- 8. Allow users to delete their own progress.

create policy user_progress_delete_own
on public.user_progress
for delete
to authenticated
using (
    (select auth.uid()) = user_id
);
