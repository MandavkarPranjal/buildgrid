# Blackbook source scaffold

This six-chapter structure follows the supplied project brief; confirm formatting, citations and institutional requirements with the supervisor. It contains no invented measurements, research citations, or claims of successful cloud experiments.

## Chapter 1 — Introduction

Problem: Small teams need clear build feedback without operating a large CI system or exposing build hosts to repository code. Motivation: combine a private control plane with disposable execution environments. Scope: approved public GitHub repositories, Bun pipelines, one concurrent CPU sandbox, private browser access. Significance: reproducible builds, historical accountability, role-based collaboration, and bounded resource use. Challenges: configuration complexity, credential isolation, queue reliability, live feedback and budget constraints.

## Chapter 2 — Literature Review

Review primary documentation for GitHub Actions, GitLab CI, Jenkins, Daytona sandbox lifecycle, PostgreSQL locking, Better Auth and Tailscale Serve. Compare hosted vs self-managed control planes, ephemeral vs persistent execution, push webhooks vs polling, and external queues vs transactional database queues. Record author/organization, document title, version, publication/access date, URL, specific claim, and limitations. Verify all sources before including bibliography entries. No comparative benchmark has yet been conducted.

## Chapter 3 — Research Objectives and Methodology

Objectives: implement reproducible immutable-commit builds, enforce project access, preserve step results, recover from worker failure, and bound estimated usage. Use iterative implementation with unit, database integration, browser and opt-in cloud validation. Independent variables: pipeline size, dependency cache condition, step failure, cancellation timing and worker interruption. Dependent variables: queue wait, provisioning duration, execution duration, outcome, cleanup latency. Record software versions, host specification, network conditions and sample size. Architecture, ER, DFD, state and sequence diagram sources are in architecture.md.

## Chapter 4 — Data Analysis and Results

Pending experiments. Export recorded queue/execution data with `bun scripts/experiments.ts > var/experiments.csv`. Add manually verified provisioning timestamps and provider resource measurements. Report sample size, median, range and uncertainty, distinguish cold/warm runs, and retain failed runs. Do not substitute mocked SDK timings for cloud measurements.

## Chapter 5 — Findings and Conclusion

Complete only after evaluation. Map each objective to observed evidence, test reports, limitations and unresolved failures. Separate implementation observations from experimentally demonstrated outcomes. No performance or cost conclusion is claimed here.

## Chapter 6 — Recommendations and Limitations

Initial limitations include a single worker concurrency slot, public trusted repositories, local artifact storage, polling latency, delayed command output, no automatic retries, incomplete account recovery and unverified provider free-plan behavior. Future work: GitHub App credentials, streaming process sessions, object storage, configurable runner policies, backup tooling, project-level quotas and notification delivery. Do not claim plan entitlements without checking the actual account.

## Viva scenario

1. Explain the private control plane and sandbox boundary.
2. Register two accounts, create a project and grant VIEWER access.
3. Show viewer cannot trigger a build or edit the pipeline.
4. Validate an invalid artifact pattern and oversized timeout.
5. Demonstrate a mocked failed build and cleanup through integration tests.
6. With separately approved credits, run the public Bun demo and inspect exact commit, steps, logs and artifact checksum.
7. Show analytics from actual persisted records and explain why estimates differ from billing.
