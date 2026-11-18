# Production readiness

BuildGrid is a working MVP under active hardening. A successful hello-world build establishes the basic execution path; it does not establish production readiness.

## Improvements verified in this pass

- Build history has search, project/status filters, clear filter-empty states and readable source/duration fields.
- Worker status is derived from a process heartbeat (10-second interval, 35-second expiry), rather than the API process's configuration alone. Heartbeats do not guarantee Daytona availability.
- Pipeline failures persist a redacted error summary alongside logs. Step UI distinguishes failed, interrupted, skipped, running, and passed steps by position.
- Project builds navigate directly to their execution details. Repository commit preview and pipeline-save feedback reduce guesswork.
- Integration tests run against a newly created, migrated temporary database. Mocked jobs cannot be consumed by the live worker. The test launcher requires a PostgreSQL role with CREATEDB permission.
- Browser-test servers start with execution disabled. Network fixtures are used only within automated filter tests; application metrics remain database-backed.
- `bun run start` launches compiled production web, API, and worker processes with graceful termination and failure propagation. A system service manager is still needed for restart-on-failure and boot startup.

## Verification

The strict type check, formatting check, 11 unit tests (37 assertions), isolated PostgreSQL integration scenario (27 assertions), production build, and Playwright workflow passed. The browser workflow was also run against `bun run start`, including pipeline edit/save, project creation, build filters, teammate add/change/remove and 390px overflow checks. Production health returned `ok` and one live worker heartbeat was observed. No runtime cloud build was started during these checks.

## Release gates still open

| Area                  | Evidence needed before a production claim                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Execution reliability | Live cancellation, deadline expiry, worker crash during provisioning, database disconnect, and provider-delete failures; verify both database outcome and actual sandbox deletion |
| Artifact boundary     | Race-resistant export, bounded download buffering, disk quotas, and adversarial traversal/symlink/size tests                                                                      |
| Authentication        | Account recovery with real email delivery, registration policy, proxy client-IP/rate-limit validation, and session lifecycle review                                               |
| Networking            | Verify actual Tailscale Serve/ACL configuration and HTTPS origin on the target host                                                                                               |
| Operations            | Service-manager installation, backup and restore drill, retention monitoring, log rotation, and cleanup alerts                                                                    |
| Data correctness      | Duration and cost semantics for interrupted attempts, pagination beyond 100 builds, and migration/upgrade tests                                                                   |
| User experience       | Accessibility audit, populated-data review across viewport sizes, concurrent-user behavior, and destructive-action feedback                                                       |
| Supply chain          | Pin all dependency ranges, review transitive packages, and exercise a clean install and release workflow in CI                                                                    |

No new runtime sandbox or repository build was launched for this hardening pass. One earlier live Bun build and deletion are documented in daytona-setup.md. Automated runner tests use mocks. The worker's existing operator-enabled setting is preserved.
