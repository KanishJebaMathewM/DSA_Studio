# Guest progress import rollout

## Deployment order

1. Apply the Supabase migration
   `20261219130000_guard_guest_progress_import.sql`.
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

Keep the database migration applied while guarded guest-import operations
may still be pending.

Only roll back to an application build that supports queue entries
containing expectedCloud and preserves guarded import semantics.

Before rolling back, disable new guest imports and allow pending
guarded operations to synchronize using a compatible application and
upgraded RPC. Any rollback build must preserve explicit user consent
even when no guarded operations remain.

If pending operations cannot be safely drained or their absence cannot
be verified, do not downgrade to an incompatible application build.

Never delete pending operations, remove expectedCloud from queued
operations, or convert guarded imports into unconditional patches.
Preserve the original guest data throughout the rollback.

During rollout, imports rejected by the older RPC remain
queued with their original operation IDs while ordinary
account edits continue synchronizing. Once database support
is available, the pending imports can be retried.

An explicit account reset supersedes previously rejected
imports without deleting the original local guest data.

## Client compatibility and consent

Close or refresh older application tabs before enabling the guarded
guest import feature. Pre-feature clients cannot read guarded queue
entries and must not be used to drain them.

Rollback builds must preserve both guarded queue compatibility and
account-specific guest import decisions. Do not restore the old
automatic-import provider, even after draining guarded operations.

Legacy automatic imports already queued as ordinary patches cannot
be distinguished reliably from ordinary account edits. Complete or
review outstanding legacy synchronization before enabling the new
feature. Do not silently discard ordinary queued edits.

Previously confirmed imports can retry through background
synchronization. Closing the pending-import dialog does not revoke
an already queued import.
