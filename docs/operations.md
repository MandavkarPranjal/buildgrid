# Operations and security

## Private access

Run database, API, worker, and web as separate supervised services under an unprivileged account. Start all commands from the repository root so `.env` and artifact paths agree. Use separate service environments: API needs database/auth/GitHub credentials; worker needs database/Daytona/GitHub credentials; the web only needs API_PORT. Keep secrets out of NEXT_PUBLIC variables. Sandboxes receive no controller environment variables.

With Tailscale already installed and authenticated by the administrator:

```bash
tailscale serve --bg http://127.0.0.1:3000
tailscale serve status
```

Set APP_URL to the resulting HTTPS tailnet URL and restart API/web. Configure tailnet ACLs/grants to allow only teammates. Keep application authentication enabled. Do not use Funnel. Serve is private tailnet ingress, not a public GitHub webhook endpoint. No Daytona VPN integration is used. These commands are documentation only; the application never changes Tailscale settings.

## Daytona activation checklist

The worker is disabled until WORKER_ENABLED=true. Enabling it authorizes costs; do this only after explicit operator approval. Build a reviewed Daytona **CPU** snapshot with Bun and Git using official Daytona documentation, pinning the Bun version and image digest. Set DAYTONA_SNAPSHOT and a unique DAYTONA_CONTROLLER_ID for this installation. Reconciliation only deletes sandboxes labelled for that controller. The worker verifies Bun and fails if unavailable; it never installs with npm. Snapshot resource sizing is configured in Daytona (recommend one CPU, 1–2 GiB memory). No provisioning script is run automatically by this project.

SDK calls were checked against installed @daytona/sdk TypeScript declarations (0.232.0): create, process.executeCommand, fs.downloadFile, get, list, delete. See https://www.daytona.io/docs/en/typescript-sdk/ . Creation is private with stop/delete policies and a 15-minute TTL as a backstop. Budget estimates are local admission controls, not authoritative billing. Review provider-side quotas as well.

## Reliability limits

Execution timeout begins when the worker claims a job. Command timeouts use the remaining deadline. Cancellation is polled every two seconds and deletes the sandbox; provider network failures can delay it. Cleanup is retried through build attempts. Worker leases expire after 90 seconds. Recovery fails an interrupted build; an operator can commit a new SHA to run again. Stop a worker gracefully before maintenance and inspect Daytona for abandoned resources after uncertain API failures.

Logs are capped at 1 MiB per execution after SDK responses arrive; command responses may consume additional temporary worker memory. Known controller secrets and common token strings are redacted; arbitrary secrets introduced by repository commands cannot be exhaustively identified. Never print secrets in pipelines.

Artifacts are restricted to dist/, build/, coverage/, at most 50 files, 10 MiB each and 50 MiB total. Symlinks/traversal are rejected during discovery. A malicious running sandbox can race discovery and downloading; approve trusted repositories only, and do not put secrets in sandboxes. Artifact buffers are downloaded through the SDK before final size verification; provider response buffering remains a memory limitation. Host paths are generated UUIDs; archive extraction is never performed. Retention cleanup runs when the worker is enabled.

Back up PostgreSQL and the artifact directory together. Run versioned migrations before starting new code; application startup never recreates schema. Local rate limits are per-process and reset on restart; deploy a proxy rate limit if running multiple API processes. Monitor structured API errors, worker errors and cleanup failures. Configure disk quotas and external service supervision. Health check `/api/health` verifies database connectivity without disclosing credentials.

Auth registration is open within the private network. Accounts have no project access until creating a project or receiving membership. Email delivery and account recovery are deferred; do not expose registration publicly. Use HTTPS for secure production cookies. API mutations require the exact configured browser Origin; API CLI clients must send it too.
