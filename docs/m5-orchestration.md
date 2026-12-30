# M5 Orchestration Foundation

## Flow

1. Atlas generates and validates a work plan; it remains `draft` until Director approval.
2. Approval atomically changes the plan to `approved`, creates one `work_plan_tasks` row per plan task, and queues only tasks with no dependencies.
3. Each task job claims its row idempotently, waits for completed prerequisites, and invokes the assigned registry agent (for example Nova or Cipher).
4. Agents return a validated JSON object containing `summary`, `evidence`, `assumptions`, and an optional artifact payload. Results are stored on the task row; artifacts are JSON payloads, not filesystem writes.
5. Once all tasks complete, Atlas receives their results and saves a Director-facing report on the work plan. The plan status becomes `completed`.
6. Provider, invalid JSON, validation, timeout, and unexpected failures mark the affected task and plan as `failed`; remaining pending tasks are marked `blocked`. Error type and a safe, human-readable message are persisted.

## Queue and execution limits

- AI jobs use a 540-second timeout, two attempts, and a bounded backoff.
- The configured queue `retry_after` minimum is 1,200 seconds so a worker timeout and retry window do not make a job visible for duplicate processing prematurely.
- Database jobs are dispatched after their surrounding transaction commits. `composer run queue:work` runs the database-backed queues with a 540-second timeout and stops after one hour; a process supervisor is still required to restart and monitor it on a persistent host.
- Agent tools and permissions remain empty. Work execution produces structured proposals and payloads; it does not edit source files, run commands, or contact external services.

## Operational gaps

- The last read-only `migrate:status` check showed all registered migrations as `Ran` on local MySQL. No migration was executed during this verification; production migration still requires a separate, verified target and approval.
- Atlas routes receive web session/CSRF middleware, `auth`, and `EnsureWorkspace`; controllers scope lookups to the authenticated user's workspace. Workspace authorization is covered by local feature tests, not a production deployment test.
- `work_plan_tasks.artifact_payload` stores generated structured content in the database. Rendered video files use the private `artifacts` disk, which can be pointed at a persistent mount; persistence across redeploys remains unverified until a host provides that volume.
