import postgres from "postgres";
// Never let integration fixtures share a queue with a running production worker.
const source = process.env.DATABASE_URL;
if (!source)
  throw new Error(
    "DATABASE_URL is required to create an isolated test database",
  );
const url = new URL(source);
const name = `buildgrid_test_${crypto.randomUUID().replaceAll("-", "")}`;
const admin = postgres(source, { max: 1 });
let created = false;
try {
  await admin.unsafe(`CREATE DATABASE "${name}"`);
  created = true;
  url.pathname = `/${name}`;
  const env = {
    ...process.env,
    DATABASE_URL: url.toString(),
    WORKER_ENABLED: "false",
    BUILDGRID_INTEGRATION: "1",
  };
  for (const command of [
    ["bun", "run", "db:migrate"],
    ["bun", "test", "tests/integration.test.ts"],
  ]) {
    const child = Bun.spawn(command, {
      env,
      stdout: "inherit",
      stderr: "inherit",
    });
    const code = await child.exited;
    if (code !== 0) {
      process.exitCode = code;
      break;
    }
  }
} finally {
  if (created) await admin.unsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
