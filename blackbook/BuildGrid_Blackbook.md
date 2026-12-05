# TITLE PAGE

AMITY UNIVERSITY ONLINE, NOIDA, UTTAR PRADESH

PROJECT REPORT

BuildGrid: Private continuous integration for small teams using isolated cloud sandboxes

In partial fulfilment of the requirement for the award of the degree of

[DEGREE NAME: Bachelor of / Master of __________]

[STREAM AND DISCIPLINE: __________]

Guide Details

Name: [GUIDE'S FULL NAME]

Designation: [GUIDE'S DESIGNATION]

Department: [DEPARTMENT NAME]

Submitted By

Name of the Student: [STUDENT'S FULL NAME]

Enrolment No.: [ENROLMENT NUMBER]

Course and Semester: [COURSE AND SEMESTER]

Academic Year: [ACADEMIC YEAR]

Submission Date: [SUBMISSION DATE]

# ABSTRACT

Small software teams require dependable feedback about whether a change can be installed, tested, and built. They also need to understand which source revision produced a result, who requested the execution, and what happened when a command failed. Operating a conventional continuous integration installation introduces responsibilities for runner maintenance, access control, scheduling, credentials, and the retention of logs and generated files. BuildGrid addresses this engineering problem through a private continuous integration control plane and disposable cloud execution environments. The project concentrates on a deliberately restricted workflow: approved public GitHub repositories, Bun-based pipelines, project-specific collaboration, and one globally active build.

The implemented system uses a TypeScript monorepo managed through Bun workspaces. A Next.js web application provides authenticated views for projects, build history, pipeline configuration, logs, artifacts, team membership, sandbox history, and analytics. The Sandboxes dashboard lets eligible team members queue a build and follow the lifecycle of its temporary execution environment alongside the build result. A Hono API applies authorization and accepts validated configuration. PostgreSQL stores application records and also serves as the durable job queue. A separate worker claims queued builds and delegates repository commands to a Daytona sandbox. Better Auth supplies account and session handling, while Drizzle defines the relational schema. The separation between the controller and execution environment allows repository commands to run without receiving the controller's database, authentication, or provider credentials.

The main design objective is traceability. Before execution, the system resolves a branch to an immutable commit and stores the repository details and pipeline configuration with the build record. Later edits to the project pipeline therefore do not redefine an already queued build. Scheduling combines transactional advisory locking with row selection using SKIP LOCKED, and a separate admission lock protects daily usage checks. Ordered step execution records command outcomes, while persisted logs are delivered through an authorized server-sent event endpoint. Artifact collection applies path and size restrictions, stores files under opaque local names, and records SHA-256 checksums. Cancellation, execution deadlines, worker heartbeats, and reconciliation address the lifecycle of interrupted builds and their sandboxes.

This study follows an implementation-oriented case-study methodology. Its primary evidence comprises the repository source, database schema, automated test definitions, operational documentation, and dated verification reports. The literature review uses a research preprint and primary documentation concerning continuous integration, workflow systems, database queue locking, and sandbox interfaces. Analysis maps research objectives to observable implementation mechanisms and reported checks. It distinguishes source inspection, mocked execution, recorded local verification, and recorded live-provider validation because these forms of evidence support different conclusions. No questionnaire, respondent survey, comparative speed trial, or independently measured billing experiment is presented.

The repository records successful local type checking, unit testing, an isolated PostgreSQL integration scenario, a browser workflow, and a production build. A later readiness report records eleven unit tests with thirty-seven assertions and an integration scenario with twenty-seven assertions. These are historical verification statements retained in the repository, rather than fresh measurements generated during preparation of this report. Separately, the Daytona setup record describes one successful Bun execution and independently verified sandbox deletion. That demonstration establishes the documented basic execution path but does not establish a statistically meaningful reliability rate, performance advantage, or production certification. Raw repeated-run timing observations and authoritative provider billing records are unavailable in the reviewed evidence.

The principal finding is that BuildGrid implements a coherent, inspectable minimum viable continuous integration workflow with explicit trust and resource boundaries. Its restrictions make the architecture understandable but limit its generality. Open issues include provider failure recovery, race-resistant artifact export, complete account recovery, accessibility review, durable operational monitoring, and evaluation under concurrent demand. The study recommends closing these evidence gaps before expanding the system to private repositories, multiple execution slots, or broader deployment. BuildGrid consequently serves as a practical software engineering project and a foundation for further controlled evaluation of private CI orchestration.

Keywords: continuous integration; BuildGrid; Bun; TypeScript; PostgreSQL queue; Daytona; sandbox execution; role-based access control; reproducible builds.

# CERTIFICATE

This is to certify that [STUDENT'S FULL NAME] of Amity University Online has carried out the project work presented in this project report entitled “BuildGrid: Private continuous integration for small teams using isolated cloud sandboxes” for the award of [DEGREE NAME AND FIELD OF SPECIALIZATION] under my guidance. The project report embodies results of original work, and studies are carried out by the student himself/herself. Certified further, that to the best of my knowledge the work reported herein does not form the basis for the award of any other degree to the candidate or to anybody else from this or any other University/Institution.

Signature of Guide: ______________________________

Name of Guide: [GUIDE'S FULL NAME]

Designation: [GUIDE'S DESIGNATION]

Department: [DEPARTMENT NAME]

Date: ____________________

Place: ____________________

# DECLARATION

I, [STUDENT'S FULL NAME], a student pursuing [COURSE AND SEMESTER] at Amity University Online, hereby declare that the project work entitled “BuildGrid: Private continuous integration for small teams using isolated cloud sandboxes” has been prepared by me during the academic year [ACADEMIC YEAR] under the guidance of [GUIDE'S FULL NAME], [DEPARTMENT NAME], [COLLEGE/UNIVERSITY NAME]. I assert that this project is a piece of original bona-fide work done by me. It is the outcome of my own effort and that it has not been submitted to any other university for the award of any degree.

Signature of Student: ______________________________

Name: [STUDENT'S FULL NAME]

Enrolment No.: [ENROLMENT NUMBER]

Date: ____________________

Place: ____________________

# TABLE OF CONTENTS

{{TOC}}

# LIST OF TABLES

{{TABLES}}

# LIST OF FIGURES

{{FIGURES}}

# CHAPTER 1: INTRODUCTION TO THE TOPIC

## 1.1 Background of the study

Software development brings together source changes, dependency updates, automated tests, and packaging steps. A feature may appear correct on an individual developer's computer while failing on another machine because an environment variable, generated file, dependency version, or uncommitted modification differs. Continuous integration provides a repeatable mechanism for detecting such differences as changes are integrated. The usefulness of a build result depends on more than the final success indicator: the team must know what was executed and retain enough information to investigate the outcome.

A small team faces an operational choice when adopting this practice. It can depend on an externally managed workflow service or operate a controller and runners itself. The second option provides room for project-specific access and execution policies, but creates responsibilities for software updates, job scheduling, storage, and incident response. A project that demonstrates these responsibilities explicitly is useful for studying the engineering behind build automation. BuildGrid is developed around that purpose, with a private application controlling work that runs in isolated cloud sandboxes.

The repository identifies BuildGrid as private continuous integration for small teams. Its implementation is an initial minimum viable product rather than a general-purpose replacement for established workflow platforms. Its narrow target is an approved public GitHub repository using a Bun pipeline. This scope keeps the study focused on authorization, immutable build inputs, lifecycle management, and understandable feedback. It also creates clear boundaries for evaluating what has been implemented and what still requires experimental evidence.

## 1.2 Problem statement and motivation

A build command runs code selected by a repository author. If that command shares the controller's environment, it can potentially interact with files or credentials needed to operate the service. Separating the execution environment from the controller therefore becomes a central architectural concern. BuildGrid places Git checkout and pipeline steps inside a Daytona sandbox, while the private API and database retain scheduling and access responsibilities. This is an execution boundary that must be supported by sound configuration and cleanup, rather than an assumption that every public repository is safe.

Another difficulty is the ambiguity of a mutable branch. A developer may queue work from the main branch and then push another commit before execution starts. If the worker simply clones the current branch tip, the recorded request and executed code can diverge. BuildGrid resolves the branch through the GitHub API and persists the commit SHA before execution. The worker checks out that exact revision and compares the checkout with the stored SHA. The pipeline definition is also copied into the build record, so a subsequent edit does not silently alter pending work.

A further motivation is operational visibility. A queue entry alone cannot explain whether a worker is alive, whether provisioning has started, or whether a step was skipped after a failure. The application separates queue states, build leases, worker presence, steps, logs, and artifacts. This separation allows a user to inspect distinct aspects of the process. However, a recent heartbeat is only evidence of worker activity; it does not guarantee that the cloud provider will accept the next request.

## 1.3 Project profile and intended users

BuildGrid is a repository-based software project, not a surveyed commercial company. Its logical organization is a Bun workspace with three applications and five shared packages. The applications are the browser-facing web interface, the API, and the worker. Shared packages contain authentication setup, configuration validation, database definitions, pipeline scheduling, and common types and validation rules. This structure supports code reuse while keeping the application entry points independently identifiable.

The intended users are project owners, developers, and viewers. An owner creates a project, configures an approved repository and pipeline, and manages project membership. A developer can run builds and inspect results. A viewer can inspect authorized project information without gaining build or management privileges. Membership is project-specific: access to one project does not imply access to another. A prospective teammate must already have an account; the current membership workflow does not send invitation email.

An administrator has a different operational role. The administrator supplies service configuration, database access, worker credentials, resource estimates, and private ingress. These duties are not represented as a complete administrative dashboard in the MVP. In the default distributed configuration, execution is disabled until explicitly enabled by the operator. The repository's installation record describes an enabled development installation, but that local state should not be confused with the defaults in versioned configuration.

## 1.4 Scope and functional boundaries

The main workflow begins with account registration and project creation. An owner registers a public GitHub repository using a constrained HTTPS URL and explicitly approves it. The pipeline editor accepts a strict JSON configuration for the Bun runtime, with an ordered list of named shell commands and optional artifact patterns. An authorized request resolves the commit, checks admission controls, and inserts a queued build. The worker later claims it and creates a sandbox from a reviewed snapshot containing Git, a shell, and Bun.

Build execution proceeds through provisioning, running, artifact collection, and a terminal outcome. The system records step output after command completion and persists logs for later retrieval. The interface supports searchable build history, status and project filters, log inspection, authorized artifact downloads, team controls, and database-derived analytics. Projects archive rather than hard-delete their build history. These features emphasize an inspectable workflow instead of only an immediate pass/fail response.

The MVP excludes private repository cloning, GitHub App installation, automatic retries, ownership transfer, and hard deletion. It does not automatically load buildgrid.json from the checked-out repository; the dashboard-saved configuration is the execution source. It also does not implement parallel stages, a dependency graph between jobs, or a complete deployment workflow. The present study treats these exclusions as boundaries of the delivered project rather than implemented features awaiting demonstration.

## 1.5 System overview and rationale

The web application communicates through a same-origin API proxy to the Hono service. The API authenticates users, checks membership, validates requests, and reads or writes PostgreSQL records. PostgreSQL also holds the queue, allowing admission and job state to remain close to the project's transactional data. The worker communicates with PostgreSQL and Daytona, and uses a local artifact directory for retained files. GitHub supplies repository and commit information; it is not the system's durable build-history store.

This architecture avoids introducing a separate message broker for the initial workload. It does, however, place queue correctness on transaction boundaries and database availability. The scheduler obtains an advisory transaction lock, checks for an existing active build, and selects the oldest eligible queued record. The current policy intentionally allows one globally active build. That restriction simplifies resource control but means that a long-running job delays unrelated queued projects, a trade-off that must be considered before increasing adoption.

Disposable execution helps avoid carrying a previous build's working tree into the next one. It does not by itself guarantee a perfectly reproducible result: dependency registries, network services, snapshot changes, and scripts can still vary. BuildGrid improves traceability by preserving code and configuration identity. Stronger reproducibility would additionally require pinned snapshots, controlled dependency retrieval, and a deliberate policy for external inputs. This distinction guides both the research objectives and the limitations discussed later.

## 1.6 Security, accountability, and resource use

Authorization is applied to resources such as projects, builds, logs, and artifact downloads. The role model limits routine work according to the user's project membership. Non-members are denied project data, and the API uses concealed-resource responses for some unauthorized operations. Keeping this logic in the service is necessary because disabling a browser button cannot prevent a crafted HTTP request. The shared permission helper and integration scenario make parts of the intended boundary inspectable.

Build output is a separate information boundary. Repository commands can print arbitrary content, including material that should never appear in a log. The logging implementation redacts known controller secrets and common token-like strings, and caps persisted output at one mebibyte. This is a practical mitigation, not exhaustive secret detection. The system also restricts artifact paths and sizes, uses opaque host storage keys, and avoids archive extraction. Its documentation identifies race and buffering risks that remain relevant even with those checks.

Resource policy is expressed through daily build admission and an estimated spending threshold. The stored hourly rate is an administrator-supplied estimate, not a quoted Daytona price. Admission reserves the configured maximum duration, while completed executions record a duration-derived estimate. These values help constrain local behavior but cannot substitute for provider invoices or provider-side quotas. The academic analysis consequently describes the policy mathematically without presenting invented savings or billing results.

## 1.7 Justification for selecting the topic

The topic brings together several areas of software engineering in a concrete, demonstrable workflow: web development, relational modelling, authentication, asynchronous processing, remote execution, and operational recovery. Each area contributes to a user-visible outcome. A successful build must be associated with the correct project and commit, a failed step must remain inspectable, and a lost worker must not leave the queue permanently blocked. This makes the project suitable for examining correctness across application boundaries.

The repository also provides a useful basis for evidence-led reporting. It contains schema definitions, validation rules, unit tests, an isolated database integration scenario, browser tests, and dated verification notes. These artifacts allow the report to distinguish implementation intent from recorded behavior. They also expose gaps: a passed mocked cleanup test cannot establish behavior during a live provider outage, and a browser workflow cannot establish accessibility for all users. The study therefore emphasizes explicit evidence levels.

The expected contribution is a documented implementation and a critical assessment of its current boundaries. It is not a claim that a custom CI tool is universally preferable to existing services. The following chapters review relevant work, define research objectives and methods, analyze the implemented mechanisms and available verification, and derive findings and recommendations. This sequence connects the original problem to the evidence that the repository can actually support.

# CHAPTER 2: REVIEW OF LITERATURE

## 2.1 Review approach

The review combines one empirical research preprint with primary technical documentation. Sources were selected for direct relevance to automated build feedback, workflow representation, database scheduling, and sandbox integration. Documentation describes capabilities and intended semantics; it is not independent evidence of BuildGrid's performance. External sources were accessed on 18 November 2026. Versioned repository code remains the authority for what this particular project implements.

## 2.2 Continuous integration as an engineering practice

Fowler (2024) describes frequent integration verified by automated builds and tests, alongside visible feedback and prompt repair of broken builds. This provides the conceptual basis for BuildGrid's ordered install and test workflow. A CI application enables these practices, while the team's integration habits determine whether they are followed. For this project, the relevant design implication is to preserve a clear association between a source revision and its result, and make that result accessible to the authorized team. Source: https://martinfowler.com/articles/continuousIntegration.html

Elazhary et al. (2021) study CI practices in three small- to medium-sized companies using interviews and activity-log mining. Their account emphasizes variation in implementation and the influence of project context on perceived benefits and feedback constraints. This supports describing BuildGrid within its specific workload and organizational assumptions. It does not support assigning the same benefits to BuildGrid without observing its users. The present study therefore evaluates implementation evidence and avoids inventing respondent opinions or extrapolating productivity improvements. Source: https://arxiv.org/abs/2103.04251

## 2.3 Established workflow systems

GitHub's documentation describes event-triggered YAML workflows composed of jobs and steps, executed through hosted or self-hosted runners (GitHub, n.d.). This supplies a useful reference vocabulary for a build system. BuildGrid currently implements a narrower ordered-step model with manual or bounded polling triggers and a private controller. The comparison concerns configuration and architecture; no benchmark against GitHub Actions was performed. Source: https://docs.github.com/en/actions/get-started/understand-github-actions

Jenkins documents pipelines as a way to express delivery stages, with pipeline definitions commonly held in a version-controlled Jenkinsfile (Jenkins, n.d.). This highlights the importance of auditable workflow definitions. BuildGrid stores its active pipeline in the controller database and snapshots it into each build. Its included buildgrid.json example documents the configuration shape, but automatic repository-file loading is absent. The review therefore identifies versioned pipeline authoring as a future design choice rather than claiming parity with Jenkins. Source: https://www.jenkins.io/doc/book/pipeline/

Table 2.1: Conceptual comparison of workflow approaches

| Aspect | GitHub Actions | Jenkins Pipeline | BuildGrid MVP |
| --- | --- | --- | --- |
| Workflow definition | Repository YAML | Jenkinsfile | Dashboard JSON, snapshotted per build |
| Execution vocabulary | Workflows, jobs, steps, runners | Pipelines, stages, steps, nodes | Build, attempt, ordered steps, sandbox |
| Trigger approach discussed | Repository events and manual triggers | Pipeline integration with source control | Manual and optional bounded polling |
| Execution arrangement | Hosted or self-hosted runners | Configurable execution nodes | Daytona sandbox adapter |
| Scope of comparison | Documentation review | Documentation review | Source inspection; no comparative timing |

## 2.4 Transactional queues and sandbox interfaces

PostgreSQL documents SKIP LOCKED as suitable for avoiding contention among consumers of a queue-like table, while warning that skipped rows do not provide a general-purpose consistent view (PostgreSQL Global Development Group, n.d.). BuildGrid combines this mechanism with a scheduler advisory lock and an active-build check. This supports an explanation of its claim algorithm, while fairness, throughput, and failure behavior still require application-level tests. Source: https://www.postgresql.org/docs/current/sql-select.html

Daytona's TypeScript SDK reference presents programmatic sandbox creation, process execution, file-system operations, and lifecycle interfaces (Daytona, n.d.). BuildGrid wraps the provider behind RunnerProvider and SandboxRunner interfaces. This permits deterministic mocked execution tests, while live behavior depends on credentials, snapshots, quotas, and the installed SDK. The reviewed online documentation displayed v0.231; the repository pins SDK 0.232.0. The project's adapter and setup notes therefore provide the implementation-specific context. Source: https://www.daytona.io/docs/en/typescript-sdk/

## 2.5 Synthesis and project positioning

The reviewed work suggests four design concerns: identifiable build inputs, explicit workflow definitions, controlled execution, and observable results. BuildGrid addresses them through commit resolution, configuration snapshots, separate sandbox execution, and persisted steps and logs. Its distinguishing combination is a small private controller, a PostgreSQL queue, and a Bun-oriented execution contract. This is an architectural positioning statement derived from the review, not evidence of a new scheduling algorithm or a superior commercial product.

The evidence gap lies in repeated evaluation under realistic operating conditions. The repository documents functional checks and a basic live-provider demonstration, but lacks a repeated timing dataset, a user study, and comprehensive failure injection. The research methodology consequently treats the implementation as a bounded case study. Its conclusions concern what has been built and documented, with further experiments proposed wherever claims would otherwise exceed the available evidence.

# CHAPTER 3: RESEARCH OBJECTIVES AND METHODOLOGY

## 3.1 Research objectives

- Objective 1: implement traceable builds using an immutable Git commit and a preserved pipeline configuration.
- Objective 2: enforce project-specific read, build, and management permissions across application resources.
- Objective 3: provide durable scheduling, ordered execution, and inspectable results through build, attempt, step, and log records.
- Objective 4: implement bounded resource admission, cancellation, deadlines, and reconciliation for interrupted executions.
- Objective 5: assess the implementation against available test evidence and identify the additional validation required before broader deployment.

## 3.2 Research problem and questions

The research problem is how a small private application can coordinate approved repository builds while retaining evidence of their inputs, outcomes, and resource lifecycle. The investigation asks whether the repository contains a complete path from an authorized request to a recorded terminal result; how it limits project access and duplicate work; and what its verification records establish about execution and cleanup. These questions can be examined using code and test artifacts without claiming a survey population.

A further question concerns the interpretation of operational measurements. Queue wait, elapsed execution time, provider runtime, and billed cost are different quantities. The study asks which of them can be computed from the current schema and which require additional observations. This guards against treating controller timestamps as CPU measurements or a configurable estimate as an invoice. The analysis explicitly separates measurable fields from planned experiments.

## 3.3 Research design

The design is an implementation-oriented, descriptive case study of one software repository at a fixed revision. The development approach reflected in the repository is modular and iterative: shared validation and schema support API and worker behavior, while tests exercise individual rules and an integrated workflow. The reporting phase uses document analysis, static inspection, and triangulation against recorded verification. It does not introduce new cloud executions or use private production records.

The unit of analysis is the BuildGrid system, with embedded units covering authentication, project access, queue admission, job claiming, execution, logging, artifacts, recovery, and result presentation. An evidence chain links each objective to source paths and available test or operational records. Where an observation is documented by a previous verification pass, the report labels it as recorded evidence rather than a fresh replication.

## 3.4 Type of data used

Primary project evidence consists of source code, schema and migration files, configuration definitions, and executable test definitions. Recorded verification reports and setup notes provide documentary evidence of previous runs. External research and official documentation form secondary contextual material for the literature review. No personal responses, institutional enrolment data, or confidential credentials were collected for the study.

Numerical material is limited to explicit software bounds and counts reported in the repository. Examples include the timeout limit, artifact size caps, unit-test counts, and the reported single live build. None of these is a representative sample of production workloads. The absence of raw repeated-run observations is itself an evaluation limitation and is retained in the results rather than filled with illustrative successes.

## 3.5 Data collection method and instrument

Collection uses a structured repository review. The procedure is to read the README and design notes, inspect shared validation and the schema, trace admission and claiming transactions, follow worker execution and cleanup, and compare those paths with test definitions. Operational notes are then checked for the exact scope of claimed verification. Finally, authoritative external sources are reviewed for the specific concepts cited in Chapter 2.

The collection instrument is an evidence matrix with fields for objective, source path, mechanism, evidence level, observed or reported outcome, and residual gap. A second instrument is the experiment export script, scripts/experiments.ts, which can export identifiers, states, triggers, creation times, queue seconds, execution seconds, and estimated cost from an authorized database. The script is documented for future use; no live database export was collected for this report.

Table 3.1: Evidence classification used in this study

| Class | Meaning | Permitted interpretation |
| --- | --- | --- |
| S: source inspection | Mechanism found in reviewed code | Implemented structure or rule, subject to runtime behavior |
| T: test definition | Executable assertion or scenario exists | Coverage intent; does not alone prove a passed run |
| V: recorded verification | Repository document states checks passed | Historical result attributed to that document |
| L: recorded live demonstration | Setup note reports provider execution | Narrow live-path evidence, not statistical reliability |
| P: planned evaluation | Procedure exists, observations absent | Future work; no measured outcome |

## 3.6 Sample size and sampling technique

The case-study sample is one repository snapshot. It includes all three application areas and all five shared packages at the workspace level, with purposive inspection of files responsible for the research objectives. This is criterion-based technical sampling: queue, authorization, execution, and result-handling paths are selected because they directly implement the studied workflow. It is not random sampling of teams, users, or CI products.

The most recent readiness document reports eleven unit tests with thirty-seven assertions and one isolated integration scenario with twenty-seven assertions. The setup document reports one successful live Bun build. Earlier verification records contain smaller counts because they describe an earlier pass. These observations are kept separate rather than added together as independent replications. The browser workflow is described qualitatively because the report does not have a new machine-readable run report from which to calculate a fresh case count.

## 3.7 Data analysis tool and method

Analysis uses source and document review, a requirements-to-evidence matrix, and descriptive interpretation of explicit constraints. The application toolchain includes Bun tests, TypeScript checking, PostgreSQL integration testing, Playwright, and the Next.js production build. Those tools are the project's verification instruments; this report does not imply that every command was rerun during document preparation. The blackbook is produced from an editable Markdown source into a formatted Word document and PDF.

For a future controlled experiment, the recommended design holds repository revision, pipeline snapshot, sandbox snapshot, and resource allocation constant. Cold and warm dependency conditions should be reported separately. Failed, cancelled, and timed-out attempts should be retained. Report sample size, median, range, and missing observations instead of selecting successful runs only. No recommended experiment in this chapter is represented as completed research.

## 3.8 System architecture

The controller accepts browser interaction through the web and API layers. The API and worker share PostgreSQL state, but repository commands execute remotely. Artifact bytes return to worker-managed local storage, while metadata stays in PostgreSQL. Private Tailscale Serve ingress is an optional documented deployment arrangement. Its actual configuration on a target host is outside the source-level findings.

![Figure 3.1: BuildGrid component architecture](assets/architecture.png)

The separation makes credential placement explicit. API service configuration includes authentication and database concerns. The worker needs cloud execution credentials; repository commands do not receive the controller environment. GitHub commit lookups are server-side operations. This architecture reduces avoidable credential exposure but still requires reviewed repositories, carefully scoped service environments, and operator oversight of external resources.

## 3.9 Database design and data flow

The schema declares fifteen tables. Four support authentication: users, sessions, accounts, and verifications. The remaining tables are projects, project_members, repositories, pipelines, builds, build_attempts, build_steps, build_logs, artifacts, worker_leases, and audit_logs. Unique constraints prevent duplicate membership, multiple current repository or pipeline records for a project, and multiple builds for the same project and commit. This last rule also blocks a manual rerun of the same recorded commit in the current design.

![Figure 3.2: Core project and build relationships](assets/entities.png)

Builds preserve the configuration and repository identity. Attempts represent worker execution records and cleanup status; steps connect to both a build and an attempt. Logs have ordered numeric identifiers suited to cursor reads. Artifacts store file identity, size, hash, and expiry rather than exposing a repository-selected host path. Worker presence shares the lease table with build leases through distinct identifiers, so the two heartbeat concepts must not be conflated.

![Figure 3.3: Level-one data flow for the build workflow](assets/dataflow.png)

## 3.10 Build lifecycle and execution procedure

The claim transaction serializes scheduler decisions through an advisory lock. It returns no job while another build is provisioning, running, or collecting. Otherwise it selects the oldest queued record, updates the state, creates an attempt, and records a worker lease. The worker validates the stored configuration, creates a sandbox, verifies Bun, clones the repository, and checks out the stored commit. Each configured step runs in order through a shell command.

![Figure 3.4: Build states and terminal outcomes](assets/states.png)

A non-zero step prevents later execution and records failure information. A monitor refreshes the lease and checks cancellation and the deadline. The finally block attempts sandbox deletion and persists terminal state. Cleanup errors cause failure and leave reconciliation work to retry. Recovery conservatively fails stale interrupted work instead of automatically executing repository code again. The state diagram describes intended lifecycle edges; the database schema itself uses an enum rather than a transition-enforcing trigger.

![Figure 3.5: Request, claim, execution, and result sequence](assets/sequence.png)

## 3.11 CI sandbox dashboard and lifecycle

The Sandboxes dashboard gives Owners and Developers a project-level launch control. The selected project must be active, with an approved repository and a saved pipeline. Viewers can inspect the history for their projects. The launch control submits to the existing build endpoint at /api/projects/:id/builds. The resulting build goes through the same commit resolution, duplicate prevention, daily admission checks, and FIFO scheduling as a build launched elsewhere in the application. The worker provisions the Daytona CPU sandbox when it claims the build. If the worker is disabled, the build waits in the queue.

The dashboard refreshes history every five seconds. The authenticated GET /api/sandboxes endpoint returns the latest 100 build records visible through project membership. Each row links to build details and includes the project, execution status, sandbox identifier when available, branch, and commit. The endpoint reads the sandbox identifier from the build and the cleanup timestamp from its most recent attempt. The feature uses existing tables and requires no new migration.

The page displays six lifecycle labels. Queued and Provisioning follow the corresponding build states. In use means an identifier exists while execution remains active. Deleted requires both an identifier and a recorded cleanup timestamp. A terminal build with an identifier and no cleanup timestamp is shown as Cleanup pending. Other records without an identifier appear as Not created. This provides visibility into the controller’s recorded cleanup state, which operators can compare with provider records during recovery.

## 3.12 Ethical and reporting considerations

The report leaves identity and supervisor fields blank for the actual student and guide to complete. Declaration and certificate text are unsigned templates; their inclusion is not verification of authorship or institutional endorsement. No repository secret is reproduced. Cloud experiments are not run as a side effect of report generation, and recorded provider activity is attributed to the installation notes. These choices preserve the distinction between a documented engineering project and evidence requiring a real participant, operator, or signatory.

# CHAPTER 4: DATA ANALYSIS, RESULTS, AND INTERPRETATION

## 4.1 Dataset and evidence boundary

The analysis covers repository revision 2f3782e5047afa4661076a227bfc1146c89db726, reviewed on 5 December 2026. The dataset comprises code, test definitions, and checked-in documentation. It does not include raw provider timing logs, an experiment CSV, screenshots captured during this report, or participant responses. The chapter therefore presents implementation results and attributed verification statements, with numerical performance findings explicitly left unmeasured.

Three documentary records are particularly relevant. docs/verification.md describes initial local checks before cloud setup. docs/production-readiness.md records a later hardening pass and a larger unit suite. docs/daytona-setup.md records snapshot configuration and one successful runtime build. Their timing and scope differ. Statements that no cloud calls occurred in a local verification pass are compatible with a separately documented cloud demonstration; they should not be collapsed into one experiment.

## 4.2 Objective-wise implementation analysis

Table 4.1: Objectives mapped to implementation and evidence

| Objective | Implementation evidence | Recorded evidence | Interpretation and remaining gap |
| --- | --- | --- | --- |
| 1: traceable inputs | enqueue snapshots configuration; executor verifies SHA | Integration inserts deterministic SHAs; live Bun path documented | Traceability mechanisms exist; full environmental reproducibility unmeasured |
| 2: project access | Shared role helper and API membership checks | Non-member and viewer scenario reported passed | Selected access paths verified historically; complete adversarial audit absent |
| 3: durable execution | PostgreSQL queue, attempts, steps, logs | Concurrent claim and mocked success/failure scenario reported passed | Functional queue path supported; throughput and fairness unmeasured |
| 4: resource lifecycle | Admission estimates, deadlines, cancellation, leases, cleanup | Queued cancellation and mocked stale recovery; one live deletion recorded | Live cancellation, timeout, and provider failures remain open |
| 5: critical assessment | Evaluation protocol and readiness gates | Repository reports local and provider-specific checks separately | Sufficient for MVP assessment; insufficient for production certification |

The strongest source-level result is consistency between the stored build identity and the worker's checkout procedure. An enqueue operation copies the repository, branch, SHA, and configuration into the build record. The worker validates the SHA format, checks out the exact commit, and verifies the resulting HEAD. This supports retrospective identification of intended inputs. It cannot prove that the build is independent of external registries or that the execution snapshot will never change.

The role model is deliberately small. Every member can read; owners can manage; developers can build. The API binds requested resources to membership before returning project information or acting on builds. The integration scenario exercises an unrelated account, then adds viewer access and checks that build and pipeline mutations remain denied. This establishes selected boundary checks in the recorded scenario, while leaving comprehensive endpoint and session-security review as further work.

## 4.3 Reported verification results

Table 4.2: Recorded checks and their practical limits

| Check | Source record | Reported result | Evidence limit |
| --- | --- | --- | --- |
| Frozen install and initial migration | docs/verification.md | Passed; fifteen tables migrated | Historical environment, not a fresh clean-room replication |
| TypeScript and formatting | docs/production-readiness.md | Passed | Static correctness does not prove runtime safety |
| Unit suite | docs/production-readiness.md | Eleven tests; thirty-seven assertions passed | Selected deterministic behavior |
| Database integration | docs/production-readiness.md | One scenario; twenty-seven assertions passed | Mocked runner, isolated database |
| Browser workflow | docs/production-readiness.md | Passed, including team changes and narrow viewport | No comprehensive accessibility or concurrency study |
| Production build and health | docs/production-readiness.md | Passed; health ok; worker heartbeat observed | Buildability and local health only |
| Live Bun execution and deletion | docs/daytona-setup.md | One successful hello-world build; deletion verified | Basic live path; no repeated reliability dataset |

The unit definitions target meaningful rules: configuration validity, forbidden transitions, role permissions, non-negative estimated cost, path restrictions, repository URL validation, redaction, filtering, step display, and duration formatting. The isolated integration scenario covers registration, project creation, invalid and valid pipeline saves, duplicate prevention, competing claims, mocked failure, recovery, viewer restrictions, queued cancellation, and mocked success. These tests offer a useful foundation but do not exhaust the behavior of all network and provider failure combinations.

Browser verification reported in the readiness document includes populated interactions such as pipeline edit/save and teammate add, role change, and removal. The same document records a production-start workflow and mobile overflow checks. This is stronger than merely rendering a landing screen, yet does not establish universal usability. Accessibility, long log navigation, large histories, and concurrent-user changes require dedicated evaluation.

## 4.4 Configuration and resource constraints

Table 4.3: Implemented limits and defaults

| Item | Bound or default | Source and interpretation |
| --- | --- | --- |
| Pipeline runtime and version | Bun; version 1 | Shared schema; other runtimes rejected |
| Execution timeout | Integer 1–10 minutes | Shared schema; worker deadline checks |
| Ordered steps | 1–20 | Shared schema; sequential execution |
| Artifact patterns | At most 10 | Restricted dist/, build/, coverage/ patterns |
| Persisted output | 1 MiB | Logging cap; SDK responses may buffer more |
| Artifact files | At most 50; 10 MiB each; 50 MiB total | Discovery and post-download checks |
| Artifact retention | Seven days | Expiry metadata; pruning depends on worker operation |
| Active builds | One globally | Claim transaction policy |
| Default daily admission | 20 builds; USD 2 estimated threshold | Administrator-configurable; global UTC day |
| Default estimated hourly rate | USD 0.10 per sandbox-hour | Local estimate, not provider pricing |
| Lease and worker presence expiry | 90 seconds; 35 seconds | Different build and process liveness checks |
| Poll selection and interval | Up to five due repositories per loop; at least five minutes per repository | Bounded polling, not instant push notification |
| Build list | Latest 100 | API cap; history beyond cap needs pagination |

These controls represent bounds rather than measured capacity. For example, the twenty-step limit does not mean that twenty long steps can all complete within ten minutes. Likewise, a one-mebibyte persisted log cap does not bound the provider SDK's entire transient response allocation. The interpretation of a limit must follow the stage at which the code applies it.

## 4.5 Timing and estimated cost interpretation

For a build with appropriate timestamps, queue wait is started_at minus created_at, and controller elapsed execution is finished_at minus started_at. scripts/experiments.ts exports both in seconds. A queued build has no start timestamp; an active build may lack a finish timestamp. Missing values must remain missing rather than being converted into zero-duration runs. The exported execution interval is not a direct observation of sandbox CPU use.

The code's estimate is max(0, elapsed seconds) multiplied by the configured hourly rate and divided by 3,600. Admission reserves timeoutMinutes multiplied by that rate and divided by 60. With the default ten-minute timeout and USD 0.10 hourly estimate, one maximum-duration reservation is approximately USD 0.0167; twenty such reservations total approximately USD 0.3333. These are arithmetic examples of the configuration, not observed spending or savings. Under those defaults the build-count limit is reached before the USD 2 threshold for that simplified case.

The admission query uses the greater of stored estimated cost and maximum-duration reservation for existing daily builds. It therefore remains conservative after short completed jobs. Failed and cancelled attempts still affect admission because records count toward the daily allowance. The uniqueness rule also means an attempted rerun of the same project and commit is rejected. These policies are relevant when interpreting empty queues, rejected requests, and daily analytics.

No mean, median, percentile, or speedup is reported for BuildGrid because a repeated runtime dataset was not collected. The single documented hello-world success cannot provide a reliable success probability or latency distribution. A future experiment should add provisioning and deletion timestamps, fixed workload labels, and independent checks of resource removal. The proposed analysis appears in Appendix C and must remain separate from the current results.

## 4.6 Reliability, security, and operational interpretation

The job claim design serializes admission to the active slot, and the integration scenario asserts that competing claims yield exactly one job. This supports the basic exclusivity policy. FIFO ordering is based on creation time and identifier among eligible queued records. The current design offers no measured fairness guarantee across projects, and one long job can increase waiting time for others. Database and provider outages remain important untested operating conditions.

Recovery treats stale leases conservatively. It removes a known sandbox and marks interrupted work failed rather than replaying commands. The provider adapter also labels sandboxes with controller and build identifiers for reconciliation. These mechanisms reduce ambiguity but do not eliminate every failure window, such as uncertainty between remote creation and local persistence. The readiness document explicitly retains live provisioning-crash and deletion-failure checks as release gates.

Artifact handling contains path restrictions, symlink checks, file-count and size validation, generated host names, and recorded hashes. These are concrete controls. The operations document still identifies a race between discovery and download and notes that SDK buffering precedes final validation. Consequently, the correct finding is a guarded artifact path for reviewed repositories with unresolved adversarial export risks, rather than a general security certification.

## 4.7 Sandbox dashboard evidence

Source inspection at the reviewed revision shows three levels of automated coverage for the sandbox feature. Unit tests exercise lifecycle label derivation. The database integration scenario asserts that the history endpoint exposes recorded sandbox identifiers and a cleanup timestamp and that a project Viewer can read the relevant row. Playwright uses mocked launch and history responses to exercise the queue confirmation, build-detail link, and disabled launch control for a Viewer. The existing dated verification reports describe earlier application checks. These new test definitions document coverage, with no fresh suite or live Daytona launch executed for this update.

A failed or cancelled build can still be shown as Deleted when cleanup is recorded. Conversely, even a successful build can show Cleanup pending when a sandbox identifier exists and deletion remains unconfirmed. Presenting these states separately helps an operator decide whether to investigate a build result or reconcile a provider resource.

## 4.8 Overall result

The available evidence supports describing BuildGrid as a working MVP with a documented local verification history and a narrow live execution demonstration. It does not support comparative claims about cost, speed, availability, or user satisfaction. The result is valuable because its architecture and limits are explicit: the project can be demonstrated and examined, while the work needed to substantiate stronger deployment claims is identifiable.

# CHAPTER 5: FINDINGS AND CONCLUSION

## 5.1 Findings

**Finding 1: BuildGrid preserves a traceable build request.** The stored commit SHA and pipeline snapshot connect a queued job to identifiable source and commands. The executor verifies the checkout rather than relying on a mutable branch tip. This satisfies the implementation part of Objective 1, while leaving external dependency and snapshot reproducibility outside the demonstrated scope.

**Finding 2: The project implements a coherent permission boundary.** Project membership differentiates read, build, and management actions, and authorization is applied in the API. The recorded integration scenario includes non-member and viewer restrictions. This supports Objective 2 for selected paths; a complete endpoint and authentication audit remains necessary before a wider deployment claim.

**Finding 3: Durable scheduling and inspectable execution are present.** PostgreSQL stores queue state, attempts, steps, logs, and results. Scheduler locking supports the single-active-build policy, and the recorded mocked integration scenario covers success, failure, competing claims, queued cancellation, and stale recovery. Objective 3 is supported at a functional MVP level, with scalability and fairness still unmeasured.

**Finding 4: Resource controls are explicit but do not establish billing or reliability guarantees.** Admission thresholds, timeouts, leases, sandbox deletion, and reconciliation provide an operational framework. One live successful execution and deletion are documented. That evidence only partially addresses Objective 4 because live cancellation, provider outages, and difficult crash windows remain open checks.

**Finding 5: The evaluation evidence has a clear boundary.** The repository reports local automated checks and a narrow provider demonstration, while retaining production release gates. No repeated benchmark, survey, or authoritative billing dataset is available. Objective 5 is addressed by mapping these evidence levels and identifying the experiments needed to support stronger conclusions.

**Finding 6: Sandbox history makes the cleanup outcome visible alongside build status.** The dashboard distinguishes resource lifecycle from execution outcome. It reuses project permissions and the existing build queue, while the latest attempt’s cleanup timestamp records the controller’s evidence of deletion.

## 5.2 Conclusion

BuildGrid demonstrates the integration of an authenticated web application, a transactional queue, and disposable remote execution into one understandable development workflow. The strongest contribution is the connection between identity, authorization, preserved inputs, execution records, and cleanup responsibilities. This connection makes the system suitable for an academic software engineering report: individual modules can be explained, but their value also depends on coordination across process and trust boundaries.

The study concludes that the implementation meets a bounded MVP purpose. It supports approved public repositories, Bun commands, project roles, and retained build evidence with explicit limits. The recorded checks provide functional support for that conclusion. They do not establish that the platform is faster, cheaper, safer under all workloads, or ready for unattended production use. Those claims require separate operational and experimental evidence.

Further progress should close known failure paths through repeated cloud experiments, independent cleanup verification, artifact hardening, account recovery, backup drills, and accessibility testing. These checks should precede expansion of concurrency and repository access. BuildGrid provides a foundation for that next stage of engineering and evaluation.

# CHAPTER 6: RECOMMENDATIONS AND LIMITATIONS OF THE STUDY

## 6.1 Recommendations

- 1. Perform controlled live cancellation and deadline tests. Record the database state and independently verify that the corresponding sandbox is removed.
- 2. Exercise worker interruption during provisioning, execution, and collection on an isolated installation. Preserve evidence of every remotely created resource.
- 3. Add provider-error and database-disconnect experiments, including repeated deletion failures, before claiming dependable unattended recovery.
- 4. Harden artifact export against changes between discovery and download, and test traversal, symlink, oversized-file, and duplicate-pattern cases adversarially.
- 5. Bound transient artifact and log buffering in addition to persisted storage limits, and measure memory behavior using large command outputs.
- 6. Implement and verify account recovery and email delivery, review registration policy, and validate session behavior behind the intended private proxy.
- 7. Introduce backup and restore procedures that keep PostgreSQL records and artifact files consistent, and demonstrate a successful restoration.
- 8. Deploy supervised processes with restart policies, disk quotas, log rotation, retention checks, and alerts for cleanup failures and stale workers.
- 9. Collect a repeated experiment dataset with fixed commit, configuration, snapshot, and resource allocation; retain failed runs and report sample sizes and missing data.
- 10. Improve instrumentation by recording provisioning, execution, collection, and verified deletion separately so that controller duration is not used as a substitute for provider runtime.
- 11. Add cursor-based pagination and evaluate large build histories before increasing retention or team size beyond the latest-100-record interface.
- 12. Review accessibility with keyboard, screen-reader, contrast, focus, and long-log navigation checks, and test realistic populated views on multiple viewport sizes.
- 13. Define a project-fair scheduling policy and per-project quotas before adding execution slots; evaluate starvation, admission contention, and provider capacity.
- 14. Pin remaining dependency ranges and review a clean install, migration, and release process. Version the approved sandbox snapshot alongside the pipeline evidence.
- 15. Consider GitHub App access, versioned repository pipeline loading, and object storage only after the current trust, credential, retention, and recovery contracts are documented and tested.

## 6.2 Limitations of the study

- 1. The investigation covers one repository revision and one application design. It does not represent a sample of organizations, teams, or CI products.
- 2. Runtime outcomes are taken from checked-in verification documents. The report preparation did not freshly replicate the full application test or deployment environment.
- 3. The recorded live sample is one successful Bun build with deletion verification. It cannot establish a failure rate, latency distribution, or availability target.
- 4. No raw repeated-run export or provider billing dataset was collected, so performance comparisons and cost-saving conclusions are unavailable.
- 5. Mocked runner tests cannot reproduce every SDK, network, quota, provisioning, or deletion failure experienced with a live provider.
- 6. The application scope is restricted to approved public GitHub repositories, the Bun runtime, sequential steps, and one globally active build.
- 7. Artifact export races and transient response buffering remain known boundaries; source controls alone do not constitute an adversarial security audit.
- 8. The project lacks a comprehensive accessibility study, participant usability study, and concurrent-user or production-load evaluation.
- 9. Private ingress, backup restoration, supervised service behavior, and provider account policies depend on installation-specific configuration beyond the reviewed source.
- 10. Student identity, degree details, original authorship, and supervisor certification require completion and confirmation by the actual signatories; this document does not independently establish them.

# BIBLIOGRAPHY / REFERENCES

## Research paper

Elazhary, O., Werner, C., Li, Z. S., Lowlind, D., Ernst, N., & Storey, M.-A. (2021). Uncovering the benefits and challenges of continuous integration practices [Preprint]. arXiv. https://doi.org/10.48550/arXiv.2103.04251

## Primary websites and documentation

Daytona. (n.d.). TypeScript SDK reference. Retrieved November 18, 2026, from https://www.daytona.io/docs/en/typescript-sdk/

Fowler, M. (2024, January 18). Continuous integration. https://martinfowler.com/articles/continuousIntegration.html

GitHub. (n.d.). Understanding GitHub Actions. GitHub Docs. Retrieved November 18, 2026, from https://docs.github.com/en/actions/get-started/understand-github-actions

Jenkins. (n.d.). Pipeline. Jenkins User Handbook. Retrieved November 18, 2026, from https://www.jenkins.io/doc/book/pipeline/

PostgreSQL Global Development Group. (n.d.). SELECT. PostgreSQL documentation. Retrieved November 18, 2026, from https://www.postgresql.org/docs/current/sql-select.html

## Project materials

BuildGrid repository contributors. (2026). BuildGrid [Source code and project documentation, revision 2f3782e5047afa4661076a227bfc1146c89db726]. Local repository snapshot. Materials used: README.md; docs/architecture.md; docs/evaluation.md; docs/verification.md; docs/production-readiness.md; docs/daytona-setup.md; docs/operations.md; packages/shared/src/index.ts; packages/db/src/schema.ts; packages/pipeline-engine/src/index.ts; apps/api/src/app.ts; apps/web/src/components/sandbox-dashboard.tsx; apps/web/src/lib/sandboxes.ts; packages/shared/src/sandbox-presentation.test.ts; apps/worker/src/; tests/integration.test.ts; tests/e2e/dashboard.spec.ts; scripts/experiments.ts.

Amity University Online. (n.d.). Project format [User-supplied Word document: PROJECT FORMAT.docx]. Institutional structure and formatting supplied for this report.

No Wikipedia material was used. No book citation is included because no book was consulted; listing unconsulted books would misrepresent the sources of the report.

# APPENDIX A: IMPLEMENTATION AND DATA DICTIONARY

## A.1 Module directory

Table A.1: Main modules and responsibilities

| Path | Responsibility |
| --- | --- |
| apps/web | Next.js interface, API proxy, project/build/team views and sandbox dashboard |
| apps/api/src/app.ts | Authentication integration, authorization, resource routes, events, analytics |
| apps/api/src/services/github.ts | Public repository and commit lookup |
| apps/worker/src/index.ts | Worker loop, enabled-state guard, maintenance orchestration |
| apps/worker/src/runners | Provider adapter and ordered execution |
| apps/worker/src/recovery | Stale execution and pending-cleanup reconciliation |
| apps/worker/src/logging | Redacted persistent output and worker presence |
| apps/worker/src/artifacts | Restricted collection, metadata, local persistence, pruning |
| packages/shared | Pipeline schemas, roles, states, estimates, redaction |
| packages/pipeline-engine | Transactional admission and claim |
| packages/db | Drizzle definitions and versioned migrations |
| packages/auth and packages/config | Account/session setup and environment validation |

## A.2 Selected data dictionary

Table A.2: Core records and integrity rules

| Record | Selected fields | Role and constraint |
| --- | --- | --- |
| projects | id, name, ownerId, archived | Project identity; owner foreign key |
| project_members | projectId, userId, role | Unique project/user pair |
| repositories | projectId, url, branch, approved | One configured repository per project |
| pipelines | projectId, config, updatedAt | One current JSON pipeline per project |
| builds | projectId, commitSha, config, status, timestamps | Unique project/commit; preserved build inputs |
| build_attempts | buildId, workerId, sandboxId, cleanedAt | Execution and cleanup record |
| build_steps | buildId, attemptId, position, exitCode | Unique attempt/position |
| build_logs | id, buildId, stepId, message | Ordered log cursor |
| artifacts | buildId, storageKey, size, sha256, expiresAt | Unique opaque storage key |
| worker_leases | id, workerId, heartbeatAt | Build liveness and separate worker-presence IDs |
| audit_logs | userId, projectId, action, metadata | Ordered record of selected API actions |

## A.3 Important API groups

Read and mutation routes include /api/projects, /api/projects/:id, /api/projects/:id/repository, /api/projects/:id/pipeline, /api/projects/:id/members, and /api/projects/:id/builds. Build-specific routes include /api/builds/:id, /api/builds/:id/cancel, /api/builds/:id/logs, and /api/builds/:id/events. Authorized file retrieval uses /api/artifacts/:id/download, and aggregated project data uses /api/analytics. Sandbox history uses /api/sandboxes and sandbox launch uses the existing project build route. Health and account routes are /api/health and /api/auth/*. Route availability does not waive authentication or role checks.

# APPENDIX B: CONFIGURATION AND DEMONSTRATION

## B.1 Example pipeline

The following configuration illustrates the accepted schema. It is an example, not evidence that this exact pipeline was executed. Commands assume the repository defines the relevant scripts; artifact collection requires matching files to exist.

```json
{
  "version": 1,
  "name": "Bun CI",
  "runtime": "bun",
  "timeoutMinutes": 10,
  "steps": [
    { "name": "Install", "run": "bun install --frozen-lockfile" },
    { "name": "Test", "run": "bun test" },
    { "name": "Build", "run": "bun run build" }
  ],
  "artifacts": ["dist/**"]
}
```

## B.2 Local setup procedure

Use the repository README for the exact environment requirements. The documented baseline is Linux, Bun 1.4.4 or later, and PostgreSQL 17 or later. Install from the frozen lockfile, copy .env.example to a private .env, set a strong authentication secret, start PostgreSQL, apply migrations, and launch the development processes from the repository root. The public source defaults to worker execution disabled. No credential value belongs in the submitted report.

```text
bun install --frozen-lockfile
cp .env.example .env
# Set private database and authentication configuration.
docker compose up -d db
bun run db:migrate
bun run dev
```

## B.3 Demonstration sequence

- Register two demonstration accounts and create a project using the owner account.
- Add the second registered account as a viewer and demonstrate read access alongside denied build and pipeline mutations.
- Show strict pipeline validation by attempting an unsupported runtime or an eleven-minute timeout, then restore a valid configuration.
- Explain repository approval, commit resolution, and the saved configuration snapshot before queueing work.
- Open Sandboxes as an Owner or Developer and review the selected project and launch requirements. As a Viewer, inspect the project history and verify that the launch control is disabled.
- Compare build status and sandbox lifecycle in the history, then use the build link to inspect the execution details.
- Use the isolated mocked integration workflow to explain failure, cleanup, queued cancellation, and stale recovery.
- If the operator separately enables authorized cloud execution, demonstrate an approved Bun repository and verify the executed SHA and actual sandbox deletion.
- Explain why logs arrive after command completion and why analytics estimates do not equal billed charges.

# APPENDIX C: REPRODUCIBLE EVALUATION PROTOCOL

## C.1 Local verification commands

The commands below describe a verification procedure; their presence is not a new pass report. The integration launcher creates and drops a temporary test database and requires CREATEDB permission. Browser tests use a dedicated database and leave inspection records. Keep application execution disabled during local automated verification.

```text
bun run check
bun run test
bun run test:integration
bun run test:e2e
bun run build
```

## C.2 Future cloud experiment record

Table C.1: Proposed raw observation fields; no observations collected

| Field | Collection rule |
| --- | --- |
| Experiment and build ID | Unique identifiers joined to persisted records |
| Commit and pipeline identity | Exact SHA and saved configuration |
| Snapshot and SDK | Approved immutable snapshot identifier and installed version |
| Environment | Host, region, CPU/memory, network conditions |
| Workload condition | Fixed pipeline; cold/warm policy documented |
| Created, claimed, provisioned | Separate UTC timestamps with origin recorded |
| Step start and finish | Preserve each exit code and missing timestamp |
| Terminal state and reason | Include failures, cancellations, and timeouts |
| Deletion requested and verified | Independent provider inspection and timestamp |
| Resource and invoice evidence | Provider-derived values, separated from local estimates |

Collect a predeclared number of repetitions appropriate to the operator's approved resource allowance. Export actual controller records with bun scripts/experiments.ts and supplement them with provider observations. Never treat mock timings as live measurements. Analyze successful and unsuccessful attempts separately and report the full sample count. An interruption experiment belongs on an isolated installation, not on an active team queue.

## C.3 Reporting checklist

Retain the command, UTC timestamp, commit, dependency-lock hash, environment, raw output, and pass/fail summary for each verification run. Record which checks were skipped and why. For figures derived from observations, preserve the source dataset and calculation method. Do not fabricate missing values, reconstruct provider billing from local estimates, or use one successful build as a production availability claim.
