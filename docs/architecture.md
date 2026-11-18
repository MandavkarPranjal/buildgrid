# Architecture

```mermaid
flowchart LR
  T[Teammate browser] --> TS[Tailscale Serve HTTPS]
  TS --> W[Next.js localhost:3000]
  W --> A[Hono localhost:3001]
  A --> P[(PostgreSQL)]
  A --> G[GitHub API]
  K[Bun worker] --> P
  K --> G
  K --> D[Daytona API]
  D --> S[CPU sandbox: Git + Bun]
  K --> F[Local artifact storage]
  A --> F
```

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticates
  USERS ||--o{ ACCOUNTS : credentials
  USERS ||--o{ PROJECTS : owns
  USERS ||--o{ PROJECT_MEMBERS : joins
  PROJECTS ||--o{ PROJECT_MEMBERS : permits
  PROJECTS ||--o| REPOSITORIES : approves
  PROJECTS ||--o| PIPELINES : configures
  PROJECTS ||--o{ BUILDS : schedules
  BUILDS ||--o{ BUILD_ATTEMPTS : executes
  BUILD_ATTEMPTS ||--o{ BUILD_STEPS : records
  BUILDS ||--o{ BUILD_LOGS : outputs
  BUILDS ||--o{ ARTIFACTS : produces
  PROJECTS ||--o{ AUDIT_LOGS : tracks
```

```mermaid
stateDiagram-v2
  [*] --> QUEUED
  QUEUED --> PROVISIONING
  QUEUED --> CANCELLED
  PROVISIONING --> RUNNING
  RUNNING --> COLLECTING
  COLLECTING --> SUCCESS
  PROVISIONING --> FAILED
  RUNNING --> FAILED
  COLLECTING --> FAILED
  PROVISIONING --> TIMED_OUT
  RUNNING --> TIMED_OUT
  COLLECTING --> TIMED_OUT
  PROVISIONING --> CANCELLED
  RUNNING --> CANCELLED
  COLLECTING --> CANCELLED
```

```mermaid
sequenceDiagram
  actor Developer
  Developer->>API: Trigger approved project
  API->>GitHub: Resolve branch to immutable SHA
  API->>DB: Budget lock + snapshot + enqueue
  Worker->>DB: Lock scheduler + claim FIFO
  Worker->>Daytona: Create sandbox
  Worker->>DB: Persist sandbox ID and attempt
  Worker->>Daytona: Verify Bun, checkout SHA, execute steps
  Worker->>DB: Persist step outputs and results
  Browser->>API: Authorized SSE connection
  API->>DB: Incremental log reads
  API-->>Browser: SSE log events
  Worker->>Daytona: Collect outputs and delete sandbox
  Worker->>DB: Terminal result
```

```mermaid
flowchart TD
  U[User] -->|credentials / configuration| P1[1. Authenticate and authorize]
  P1 -->|project / pipeline| D1[(Projects and pipelines)]
  P1 -->|build request| P2[2. Resolve commit and admit job]
  P2 --> D2[(Queue and builds)]
  D2 --> P3[3. Isolated execution]
  P3 --> D3[(Steps and logs)]
  P3 --> D4[(Artifacts)]
  D3 --> P4[4. Authorized results and analytics]
  D4 --> P4
  P4 --> U
```

Queue claims use a PostgreSQL transaction, an advisory scheduler lock and FOR UPDATE SKIP LOCKED. Admission uses a distinct advisory lock to prevent concurrent budget checks from oversubscribing the daily allowance. Foreign keys preserve history; projects archive rather than cascade-delete builds. UUID identifiers are generated in the controller. Logs and audit events use ordered bigint identifiers.
