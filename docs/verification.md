# Local verification — 18 November 2026

This report records the initial application verification, before cloud configuration. Subsequent snapshot creation and SDK authentication are documented in [Daytona setup](daytona-setup.md).

Verified with Bun 1.4.4 and a project-local PostgreSQL 18.7 instance on 127.0.0.1:55432. PostgreSQL and matching OpenSSL libraries were extracted into ignored `var/postgres-bin/`; no system package or service was changed. This development cluster uses loopback trust authentication. Use password authentication and the documented database configuration for deployment.

- Frozen Bun install: passed; Monaco assets copied locally by a Bun postinstall script.
- Drizzle initial migration: applied to a real PostgreSQL database (15 tables).
- Strict TypeScript check: passed.
- Formatting: passed.
- Unit suite: eight tests passed (27 assertions); database suite explicitly skipped by the ordinary test command.
- Database integration: one end-to-end scenario passed (24 assertions), covering auth, project/pipeline creation, non-member and viewer access, duplicate prevention, concurrent claims, mocked failed/successful execution, cancellation, and stale recovery.
- Playwright Chromium: registration, project creation, actual Monaco edit/save, empty build history, and mobile overflow checks passed. No cloud execution is involved.
- Next.js production build: passed with Bun runtime execution and no package-manager fallback after adding explicit type dependencies.
- Bun demo: install, strict typecheck, test, and build passed.
- Local health endpoint: database connectivity returned `ok`.

Screenshots were inspected at desktop and 390px widths. Landing-page rhythm/performance checkers were not run: this is an authenticated multi-page dashboard, not a static landing page. No comprehensive accessibility audit or production load test has been performed.

No Daytona API calls, cloud resources, purchases, or Tailscale configuration changes were made. Daytona adapter behavior is type-checked and exercised through mocked runner interfaces, not live-provider certified. Academic files are scaffolds and protocols, not research results.

The ignored local `.env` points to the development database and keeps WORKER_ENABLED=false. To restart this machine's local database if needed, from the repository root:

```bash
LD_LIBRARY_PATH="$PWD/var/postgres-bin/usr/lib" var/postgres-bin/usr/bin/pg_ctl -D var/postgres-data -l var/postgres.log -o '-h 127.0.0.1 -p 55432 -k /tmp' start
bun run dev
```

The standard setup on a fresh checkout remains in README.md; ignored binaries and database files are not part of the distributed project. Browser test accounts/projects are intentionally left in this development database for inspection. Integration fixtures are removed after each run.
