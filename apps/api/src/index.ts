import { app } from "./app";
import { env } from "@buildgrid/config";
Bun.serve({
  hostname: "127.0.0.1",
  port: env.API_PORT,
  fetch: app.fetch,
  idleTimeout: 60,
});
console.log(`BuildGrid API listening on 127.0.0.1:${env.API_PORT}`);
