# Guest progress import rollout

## Deployment order

1. Apply the Supabase migration
   `20261213130000_guard_guest_progress_import.sql`.
2. Verify that the updated progress RPC supports guarded guest imports.
3. Confirm the database regression tests pass.
4. Deploy the application containing the guest import feature.

## Compatibility during rollout

The older RPC rejects the guest-import operation with
"Invalid operation kind".

The application reports that guest import is temporarily unavailable.
Original guest data and pending operations remain stored locally.

Users can retry synchronization after the database migration is applied.

The application must not fall back to an unconditional progress patch,
because that would bypass the conflict protection.

## Rollback

Roll back the application before removing database support for guarded
guest imports. Preserve local guest data and pending operations.
