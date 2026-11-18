import { mkdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { db, artifacts, sql } from "@buildgrid/db";
import { env } from "@buildgrid/config";
import type { SandboxRunner } from "../runners/daytona";
const fileSchema = z
  .array(
    z.object({
      path: z
        .string()
        .regex(/^(dist|build|coverage)\/[a-zA-Z0-9_./-]+$/)
        .refine((s) => !s.includes("..")),
      size: z
        .number()
        .int()
        .nonnegative()
        .max(10 * 1024 * 1024),
    }),
  )
  .max(50);
export async function collect(
  s: SandboxRunner,
  buildId: string,
  patterns: string[],
) {
  if (!patterns.length) return;
  const script = `const fs=require('fs');const root='/tmp/buildgrid-repo';process.chdir(root);const out=[];for(const pattern of ${JSON.stringify(patterns)})for(const path of new Bun.Glob(pattern).scanSync({onlyFiles:true,followSymlinks:false})){const real=fs.realpathSync(path);if(!real.startsWith(root+'/')||fs.lstatSync(path).isSymbolicLink())continue;out.push({path,size:fs.statSync(path).size});if(out.length>50)throw Error('Artifact count limit exceeded');}console.log(JSON.stringify(out));`;
  const response = await s.exec(
    `cd /tmp/buildgrid-repo && bun -e ${quote(script)}`,
    30,
  );
  if (response.exitCode !== 0) throw new Error("Artifact discovery failed");
  const files = fileSchema.parse(JSON.parse(response.result));
  if (files.reduce((n, f) => n + f.size, 0) > 50 * 1024 * 1024)
    throw new Error("Artifact total exceeds 50 MiB");
  await mkdir(resolve(env.ARTIFACT_ROOT), { recursive: true });
  for (const f of files) {
    const data = await s.download(`/tmp/buildgrid-repo/${f.path}`);
    if (data.length !== f.size || data.length > 10 * 1024 * 1024)
      throw new Error("Artifact size changed or exceeded limit");
    const id = crypto.randomUUID();
    await Bun.write(resolve(env.ARTIFACT_ROOT, id), data);
    try {
      await db.insert(artifacts).values({
        id,
        buildId,
        name: f.path,
        storageKey: id,
        size: data.length,
        sha256: new Bun.CryptoHasher("sha256").update(data).digest("hex"),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      });
    } catch (e) {
      await unlink(resolve(env.ARTIFACT_ROOT, id));
      throw e;
    }
  }
}
export function quote(s: string) {
  return "'" + s.replaceAll("'", "'\"'\"'") + "'";
}
export async function prune() {
  const expired =
    await sql`SELECT id,storage_key FROM artifacts WHERE expires_at<now()`;
  for (const row of expired) {
    if (!/^[0-9a-f-]{36}$/.test(row.storage_key)) continue;
    await unlink(resolve(env.ARTIFACT_ROOT, row.storage_key)).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    await sql`DELETE FROM artifacts WHERE id=${row.id}`;
  }
}
