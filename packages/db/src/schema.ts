import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  uniqueIndex,
  index,
  bigserial,
  doublePrecision,
} from "drizzle-orm/pg-core";
import type { Pipeline } from "@buildgrid/shared";
const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();
export const role = pgEnum("project_role", ["OWNER", "DEVELOPER", "VIEWER"]);
export const status = pgEnum("build_status", [
  "QUEUED",
  "PROVISIONING",
  "RUNNING",
  "COLLECTING",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "TIMED_OUT",
]);
export const user = pgTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: now(),
  updatedAt: now(),
});
export const session = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: timestamp().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: now(),
    updatedAt: now(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);
export const account = pgTable("accounts", {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: text(),
  password: text(),
  createdAt: now(),
  updatedAt: now(),
});
export const verification = pgTable("verifications", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp().notNull(),
  createdAt: now(),
  updatedAt: now(),
});
export const projects = pgTable("projects", {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull().default(""),
  ownerId: text()
    .notNull()
    .references(() => user.id),
  archived: boolean().notNull().default(false),
  createdAt: now(),
});
export const members = pgTable(
  "project_members",
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => projects.id),
    userId: text()
      .notNull()
      .references(() => user.id),
    role: role().notNull(),
  },
  (t) => [uniqueIndex("member_unique").on(t.projectId, t.userId)],
);
export const repositories = pgTable("repositories", {
  id: text().primaryKey(),
  projectId: text()
    .notNull()
    .references(() => projects.id)
    .unique(),
  url: text().notNull(),
  branch: text().notNull().default("main"),
  approved: boolean().notNull().default(false),
  polling: boolean().notNull().default(false),
  lastCommit: text(),
  lastPolledAt: timestamp({ withTimezone: true }),
  createdAt: now(),
});
export const pipelines = pgTable("pipelines", {
  id: text().primaryKey(),
  projectId: text()
    .notNull()
    .references(() => projects.id)
    .unique(),
  config: jsonb().$type<Pipeline>().notNull(),
  updatedAt: now(),
});
export const builds = pgTable(
  "builds",
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => projects.id),
    repositoryUrl: text().notNull(),
    branch: text().notNull(),
    commitSha: text().notNull(),
    config: jsonb().$type<Pipeline>().notNull(),
    status: status().notNull().default("QUEUED"),
    trigger: text().notNull().default("manual"),
    sandboxId: text(),
    cancelRequested: boolean().notNull().default(false),
    createdAt: now(),
    startedAt: timestamp({ withTimezone: true }),
    finishedAt: timestamp({ withTimezone: true }),
    error: text(),
    exitCode: integer(),
    estimatedCost: doublePrecision().notNull().default(0),
  },
  (t) => [
    uniqueIndex("build_commit_unique").on(t.projectId, t.commitSha),
    index("queue_idx").on(t.status, t.createdAt),
  ],
);
export const attempts = pgTable("build_attempts", {
  id: text().primaryKey(),
  buildId: text()
    .notNull()
    .references(() => builds.id),
  workerId: text().notNull(),
  sandboxId: text(),
  cleanedAt: timestamp({ withTimezone: true }),
  startedAt: now(),
  finishedAt: timestamp({ withTimezone: true }),
});
export const steps = pgTable(
  "build_steps",
  {
    id: text().primaryKey(),
    buildId: text()
      .notNull()
      .references(() => builds.id),
    attemptId: text()
      .notNull()
      .references(() => attempts.id),
    position: integer().notNull(),
    name: text().notNull(),
    exitCode: integer(),
    startedAt: now(),
    finishedAt: timestamp({ withTimezone: true }),
  },
  (t) => [uniqueIndex("step_attempt_position").on(t.attemptId, t.position)],
);
export const logs = pgTable(
  "build_logs",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    buildId: text()
      .notNull()
      .references(() => builds.id),
    stepId: text().references(() => steps.id),
    message: text().notNull(),
    createdAt: now(),
  },
  (t) => [index("log_cursor_idx").on(t.buildId, t.id)],
);
export const artifacts = pgTable("artifacts", {
  id: text().primaryKey(),
  buildId: text()
    .notNull()
    .references(() => builds.id),
  name: text().notNull(),
  storageKey: text().notNull().unique(),
  size: integer().notNull(),
  sha256: text().notNull(),
  createdAt: now(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});
export const leases = pgTable("worker_leases", {
  id: text().primaryKey(),
  workerId: text().notNull(),
  heartbeatAt: now(),
});
export const auditLogs = pgTable("audit_logs", {
  id: bigserial({ mode: "number" }).primaryKey(),
  userId: text().references(() => user.id),
  projectId: text().references(() => projects.id),
  action: text().notNull(),
  metadata: jsonb(),
  createdAt: now(),
});
