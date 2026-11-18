import { sql } from "@buildgrid/db";
import { Daytona } from "@daytona/sdk";
export interface SandboxRunner {
  id: string;
  exec(
    command: string,
    timeout: number,
  ): Promise<{ exitCode: number; result: string }>;
  download(path: string): Promise<Uint8Array>;
  remove(): Promise<void>;
}
export interface RunnerProvider {
  create(buildId: string): Promise<SandboxRunner>;
  remove(id: string): Promise<void>;
}
export class DaytonaProvider implements RunnerProvider {
  private client = new Daytona({ requestTimeoutMs: 30000 });
  async create(buildId: string) {
    if (!process.env.DAYTONA_SNAPSHOT)
      throw new Error(
        "DAYTONA_SNAPSHOT must name a reviewed snapshot containing Bun and Git",
      );
    const s = await this.client.create(
      {
        snapshot: process.env.DAYTONA_SNAPSHOT,
        labels: {
          buildgrid: "true",
          "build-id": buildId,
          "controller-id": process.env.DAYTONA_CONTROLLER_ID!,
        },
        public: false,
        autoStopInterval: 12,
        autoDeleteInterval: 0,
        ttlMinutes: 15,
      },
      { timeout: 60 },
    );
    return {
      id: s.id,
      exec: async (command: string, timeout: number) => {
        const r = await s.process.executeCommand(
          command,
          undefined,
          undefined,
          timeout,
        );
        return { exitCode: r.exitCode, result: r.result };
      },
      download: (path: string) => s.fs.downloadFile(path, 30),
      remove: () => this.remove(s.id),
    };
  }
  async reconcile() {
    for await (const sandbox of this.client.list({
      labels: {
        buildgrid: "true",
        "controller-id": process.env.DAYTONA_CONTROLLER_ID!,
      },
    })) {
      const buildId = sandbox.labels?.["build-id"];
      if (!buildId) continue;
      const [active] =
        await sql`SELECT b.id FROM builds b JOIN worker_leases l ON l.id=b.id WHERE b.id=${buildId} AND b.status IN ('PROVISIONING','RUNNING','COLLECTING') AND l.heartbeat_at>now()-interval '90 seconds'`;
      if (!active) await this.remove(sandbox.id);
    }
  }
  async remove(id: string) {
    try {
      const s = await this.client.get(id);
      await this.client.delete(s, 60);
    } catch (e) {
      if (e instanceof Error && /not found|404/i.test(e.message)) return;
      throw e;
    }
  }
}
