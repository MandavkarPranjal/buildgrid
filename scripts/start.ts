// Run after `bun run build`. A service manager should supervise this process.
const commands = [
  ["bun", "apps/api/src/index.ts"],
  ["bun", "apps/worker/src/index.ts"],
  ["bun", "run", "--cwd", "apps/web", "start"],
];
const children = commands.map((command) =>
  Bun.spawn(command, { stdout: "inherit", stderr: "inherit" }),
);
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
const first = await Promise.race(
  children.map(async (child, index) => ({ index, code: await child.exited })),
);
if (!stopping) {
  console.error(
    JSON.stringify({
      level: "error",
      service: commands[first.index]![1],
      message: "Service exited; stopping the instance",
      exitCode: first.code,
    }),
  );
  process.exitCode = first.code || 1;
}
stop();
await Promise.all(children.map((child) => child.exited));
export {};
