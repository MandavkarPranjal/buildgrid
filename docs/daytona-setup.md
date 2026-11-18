# Daytona setup for this installation

Configured on 18 November 2026 using Daytona v0 CLI 0.232.0 and SDK 0.232.0. The CLI login is owned by the operator; no browser login token was copied into BuildGrid.

## Snapshot

`buildgrid-bun` was built in Daytona and reached `active` state with 1 CPU, 1 GiB memory, 3 GiB disk, and zero GPUs. The source is [the Dockerfile](../infra/daytona/Dockerfile). Its base-image digest was recorded from the successful build. Repository commands run as the image's `bun` user.

Snapshot build checks passed for Bun 1.4.4, Git 2.47.3, shell execution, and writable `/tmp`. Initial snapshot setup did not launch a runtime sandbox. Subsequently, the manually queued `hello world bun` build completed successfully on 18 November 2026: Bun installed dependencies with the frozen lockfile and `bun run index.ts` printed `Hello via Bun!`. Sandbox deletion was independently verified through the SDK. The snapshot build itself used Daytona cloud infrastructure; no claim is made about the provider's billing amount.

To rebuild explicitly (the name must be unused, or choose a new versioned name):

```bash
daytona-v0 snapshot create buildgrid-bun --dockerfile infra/daytona/Dockerfile --cpu 1 --memory 1 --disk 3 --sandbox-class container
```

Dockerfile build commands and package installation run in Daytona, not on the controller host. No local Docker daemon is required for this CLI Dockerfile workflow.

## Credentials

A dedicated worker API key was created using the authenticated CLI profile's organization, with only `write:sandboxes` and `delete:sandboxes` resource permissions. Snapshot reads are implicit in Daytona v0. The key expires on 16 February 2027. It is stored in the ignored root `.env` with file permissions 600; it is never included in Docker build context or source control. Non-secret key metadata is recorded locally in ignored `var/daytona-setup.json`. Manage/revoke the key through Daytona's API Keys dashboard.

`DAYTONA_SNAPSHOT` and a unique `DAYTONA_CONTROLLER_ID` are configured in the same environment. SDK snapshot lookup verifies authentication without creating a runtime sandbox.

## Start builds

The worker is now enabled (`WORKER_ENABLED=true`) after the queued build was requested. New queued builds can execute automatically and may consume credits. To pause execution, set `WORKER_ENABLED=false` and restart the local services. Restart with the root `bun run dev` command for development, or restart the supervised worker in production. Use the dashboard's Run build action to schedule the first approved repository.

The credential in this development `.env` is loaded by root processes. For production, provide it exclusively to the worker's service environment as described in operations.md.
