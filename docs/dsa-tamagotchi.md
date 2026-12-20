# DSA Tamagotchi (Byte)

**Byte** is DSA Studio's virtual baby-chick coding companion, accessible via a floating bottom-right widget across workspace routes (hidden on `/login` and `/s/*` shared sheets).

## Database Migration

Migration: [`supabase/migrations/20261220000000_create_dsa_pet.sql`](../supabase/migrations/20261220000000_create_dsa_pet.sql)

> This migration has **not** been applied to the remote production Supabase project.

### Tables

1. **`public.dsa_problem_catalog`** — database-owned canonical catalog of valid problem IDs seeded from `UNIQUE_PROBLEM_IDS` (`src/data/problems.ts`). Verified against app data by `tests/pet-catalog-sync.test.tsx`.
2. **`public.user_pet_state`** — one row per authenticated user storing `xp`, `last_solved_at`, `unlocked_cosmetics`, and `equipped_cosmetic`.
3. **`public.user_pet_xp_awards`** — idempotent per-user ledger (`primary key (user_id, problem_id)`) recording every problem that has already awarded XP.

### Security & RLS

- Row-Level Security is enabled on all three tables.
- Direct `INSERT`, `UPDATE`, and `DELETE` privileges are revoked from `public`, `anon`, and `authenticated`. `public.dsa_problem_catalog` also revokes `SELECT` from `public`, `anon`, and `authenticated`.
- Authenticated users have `SELECT` access only to their own rows (`(select auth.uid()) = user_id`) on `public.user_pet_state` and `public.user_pet_xp_awards`.
- `unlocked_cosmetics` is constrained to allowed identifiers (`'star-pin'`, `'grad-cap'`, `'sparkle-burst'`).
- Mutations happen strictly through two `security definer` RPCs (`set search_path = ''`, verified `auth.uid() = p_expected_user_id`, advisory transaction lock per user):
  - `public.sync_user_pet_state(p_expected_user_id uuid)`: awards `+10 XP` strictly for confirmed `completed = true` rows in `public.user_progress` joined against `public.dsa_problem_catalog` that have not already been rewarded. Caller-supplied problem ID lists are never accepted. Future-dated or non-finite `completed_at` values are clamped to `now()`. Unchecking or re-checking a previously rewarded problem never removes or duplicates XP.
  - `public.set_user_pet_cosmetic(p_expected_user_id uuid, p_cosmetic text)`: persists the user's selected unlocked accessory (`'none'`, `'star-pin'`, `'grad-cap'`, or `null`).

> **Note:** Because DSA Studio tracks self-reported completions without a remote code-judge backend, authenticated users can still mark genuine catalog problems completed up to the finite catalog cap. When adding new problems to `src/data/problems.ts`, add a corresponding migration inserting those IDs into `public.dsa_problem_catalog`.

### Graceful Fallback Before Migration Deployment

If the migration has not yet been applied in an environment, `syncPetState` detects the missing table/RPC error codes and derives a read-only snapshot from the authenticated user's existing RLS-protected `public.user_progress` rows (`persistenceMode: "progress-derived"`). No fake pet progress is stored in `localStorage`.

### Guest Mode

Unauthenticated visitors see a live read-only preview derived from their existing guest browser progress (`dsa-sheet-progress-v1`) with no separate persistent pet storage. Switching between guest and authenticated accounts immediately clears in-memory pet state so accounts stay strictly isolated.

## Database Tests

pgTAP verification lives in [`supabase/tests/database/dsa_pet.test.sql`](../supabase/tests/database/dsa_pet.test.sql).
