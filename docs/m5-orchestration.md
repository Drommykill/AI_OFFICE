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
- Configure the Windows worker with a timeout below `retry_after`, for example `php artisan queue:work database --timeout=540 --tries=2`.
- Agent tools and permissions remain empty. Work execution produces structured proposals and payloads; it does not edit source files, run commands, or contact external services.

## Operational gaps

- The additive execution-tracking migration is pending on the local MySQL database. Apply it deliberately before using orchestration against that database; it was not run during implementation or verification.
- Atlas routes are defined in `routes/web.php`, so they receive the web session/CSRF middleware. They do not currently have explicit authentication or rate limiting.
- `work_plan_tasks.artifact_payload` stores structured content in the database; no artifact file store or filesystem writer is implemented.
