# BuildGrid

Private continuous integration for small teams. TypeScript, Bun workspaces, Next.js, Hono, PostgreSQL, Better Auth, and isolated Daytona execution.

## Run locally

Requirements: Linux, Bun 1.4.4+, PostgreSQL 17+ (or Docker Compose). All application listeners bind to localhost. No cloud resources are created by installation, migration, tests, or the default worker.

```bash
bun install --frozen-lockfile
cp .env.example .env
# Replace BETTER_AUTH_SECRET with a random secret of at least 32 characters.
docker compose up -d db
bun run db:migrate
bun run dev
```

Open http://localhost:3000 and register an account (password minimum: 12 characters). Create a project, register and explicitly approve a public GitHub repository, edit its pipeline, and queue a build. **The worker is disabled by default:** queued builds wait until an administrator enables execution. Never enable it without authorizing cloud usage and reviewing repository code.

```bash
bun run check
bun run test
bun run test:integration  # creates, migrates, and drops an isolated test database
bun run test:e2e         # dedicated database; creates persistent test accounts/projects
bun run build
bun run start  # production processes; supervise with your service manager
# Alternatively, production: run each as a separate supervised process from repository root
bun run apps/api/src/index.ts
bun run apps/worker/src/index.ts
bun run --cwd apps/web start
```

The integration script creates a temporary PostgreSQL database, migrates it, runs mocked worker tests, and drops it in a finally block. Its database role needs CREATEDB permission. Fixtures never enter the live database queue. E2E records remain for inspection. Playwright requires its Chromium browser (`bunx playwright install chromium`). Ordinary Bun tests never create cloud resources.

## Add teammates

Each teammate first registers at your private BuildGrid URL. As a project owner, open **Team**, select the project, enter their registered email, choose **Developer** (run builds and inspect results) or **Viewer** (inspect results), and click **Add teammate**. The member list lets owners change roles or remove access. Membership is project-specific; no invitation email is sent.

## Create a CI sandbox

Open **Sandboxes**, choose a project with an approved repository and saved pipeline, and click **Create sandbox & run build**. Owners and Developers can submit builds; Viewers can inspect sandbox history. Submission enters the existing FIFO queue. When the worker claims the build, it provisions a fresh private CPU sandbox, executes the saved pipeline at an immutable commit, and deletes the sandbox afterward. Creation uses Daytona credits and remains subject to the daily build/spend limits. Builds for an already-recorded project/commit are rejected by the current duplicate policy.

The history separates execution status from resource lifecycle: Queued, Provisioning, In use, Deleted, Not created, or Cleanup pending. Deleted means a cleanup timestamp was recorded; Cleanup pending remains visible if a terminal build has an unconfirmed deletion. These sandboxes are temporary CI environments, not independent interactive workspaces. No new database migration is needed; the page reads existing builds and build attempts.

## Configuration

Bun loads `.env` from the root; launch the root scripts from this directory. Restart processes after configuration changes.

| Variable               | Purpose / default                                                              |
| ---------------------- | ------------------------------------------------------------------------------ |
| DATABASE_URL           | Required PostgreSQL connection URL; private loopback database                  |
| BETTER_AUTH_SECRET     | Required random session secret, minimum 32 characters                          |
| APP_URL                | Browser origin and trusted auth origin, `http://localhost:3000`                |
| API_PORT               | Loopback API port, `3001`                                                      |
| WORKER_ENABLED         | `false`; explicit administrator opt-in to cloud execution                      |
| DAYTONA_API_KEY        | Worker-only credential; required when execution enabled                        |
| DAYTONA_SNAPSHOT       | Worker-only reviewed CPU snapshot with Git, sh, and Bun                        |
| GITHUB_TOKEN           | Optional server-side GitHub API token; never sent into sandboxes               |
| DAILY_BUILD_LIMIT      | Global UTC daily admission cap, `20`                                           |
| ESTIMATED_DAILY_BUDGET | Global daily admission estimate threshold in USD, `2`                          |
| ESTIMATED_HOURLY_RATE  | Administrator cost estimate per sandbox hour, `0.10`; **not a provider price** |
| ARTIFACT_ROOT          | Local artifact directory relative to launch directory, `./var/artifacts`       |
| POSTGRES_PASSWORD      | Compose database password; change the development default                      |

The estimate reserves each admitted build's maximum configured duration. It is deliberately conservative and does not represent billing balance. Actual completed duration estimates appear in analytics. Failed and cancelled attempts count toward the daily limit. A project/commit unique constraint prevents duplicate runs, including manual reruns of an already recorded commit in this MVP.

## Implemented

- Email/password accounts and secure sessions via Better Auth; same-origin Next.js API proxy.
- Project creation/archive, repository approval, pipeline editing, project membership roles and protected project resources.
- Strict `buildgrid.json` validation and immutable build snapshots; GitHub API commit resolution.
- FIFO PostgreSQL queue, transactional claims, default single global active build, cancellation flags, heartbeat and stale build handling.
- Daytona SDK adapter, Bun availability check, exact commit checkout, ordered steps, command-completion logs, cleanup and disabled-by-default execution.
- Persistent SSE log delivery, search, downloads, automatic scrolling, known-secret redaction, 1 MiB persisted output limit.
- Individual artifact files (no archive extraction), local opaque storage keys, SHA-256 validation, authorized download, seven-day retention.
- Database-driven dashboard, searchable build history with project/status filters, pipeline editor, artifacts, team controls and analytics with empty/error states.
- Live worker presence distinct from build leases, recorded failure reasons, accurate terminal step states, and project commit preview.

## Limits and release status

This is an initial MVP implementation, **not a production certification**. Daytona snapshot creation, SDK authentication, one live Bun pipeline, and sandbox deletion have been verified for this installation. Broader provider failure and recovery testing remains pending. See [Daytona setup](docs/daytona-setup.md) for the configured snapshot and credential lifecycle. Review [security and operations](docs/operations.md) before deployment. Worker recovery conservatively fails interrupted builds rather than rerunning repository code. Configuration comes from the dashboard and is snapshotted; automatic loading of repository `buildgrid.json` is not implemented. No automatic retries, private repositories, GitHub App installation, email verification/recovery delivery, ownership transfer, or hard deletion. Settings are administrator environment configuration. Project rename is available through the PATCH API. Polling is bounded to five due repositories per loop and no more often than every five minutes per repository; large installations need a global API request budget. API pagination is limited to the latest 100 builds. Commands return output after completion rather than streaming from Daytona. All-time analytics include cancelled attempts in totals.

## Documentation

- [Operations and security](docs/operations.md)
- [Architecture and diagrams](docs/architecture.md)
- [Academic blackbook scaffold](docs/blackbook.md)
- [Test and experiment protocol](docs/evaluation.md)

MIT licensed. Contributions should include strict type checks, meaningful tests, and migrations for database changes.
