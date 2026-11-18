import { cp, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
const source = dirname(
  Bun.resolveSync("monaco-editor/package.json", process.cwd()),
);
await mkdir("apps/web/public/monaco", { recursive: true });
await cp(`${source}/min/vs`, "apps/web/public/monaco/vs", { recursive: true });
