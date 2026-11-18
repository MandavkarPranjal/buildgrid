# Evaluation protocol

Use a dedicated PostgreSQL database and an isolated artifact directory. Normal tests mock the runner and never access Daytona. Real cloud tests are manual and require explicit operator approval; no real integration test is wired into ordinary commands.

| Case      | Setup              | Action            | Expected                   | Actual / evidence |
| --------- | ------------------ | ----------------- | -------------------------- | ----------------- |
| AUTH-01   | Registered account | Correct password  | Session issued             | Pending run       |
| RBAC-01   | Non-member         | Read project      | 404, no project data       | Pending run       |
| PIPE-01   | Timeout 11 minutes | Save config       | Validation error           | Pending run       |
| QUEUE-01  | One queued job     | Concurrent claims | Exactly one claim          | Pending run       |
| RUN-01    | Mock step exits 1  | Execute           | FAILED + cleanup           | Pending run       |
| REC-01    | Stale heartbeat    | Reconcile         | FAILED + delete            | Pending run       |
| CANCEL-01 | Active sandbox     | Cancel            | Sandbox removed, CANCELLED | Pending cloud run |
| ART-01    | Known demo output  | Download          | SHA-256 matches            | Pending cloud run |

Record test command, UTC timestamp, commit, dependency lock hash, pass/fail counts and captured output. Browser workflow covers registration, project creation, pipeline view and empty history. Expand it as features mature.

For cloud experiments, reserve an explicit maximum number of runs and cost allowance before starting. Compare install/test/build pipelines under fixed snapshots. Collect queue wait, provisioning duration, step duration, total wall time, result and verified cleanup time. Simulate worker termination only on an isolated instance. Restore it and verify resources in Daytona independently. Preserve all raw records, avoid synthetic successes and mark missing observations. Exported controller runtime is not actual CPU time or authoritative billing.
