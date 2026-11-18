import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "@buildgrid/config";
import * as schema from "./schema";
export const sql = postgres(env.DATABASE_URL, { max: 10 });
export const db = drizzle(sql, { schema, casing: "snake_case" });
export * from "./schema";
