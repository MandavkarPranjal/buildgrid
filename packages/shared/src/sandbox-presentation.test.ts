import { test, expect } from "bun:test";
import { sandboxLifecycle } from "../../../apps/web/src/lib/sandboxes";
test("sandbox lifecycle separates build outcomes from cleanup", () => {
  expect(
    sandboxLifecycle({
      status: "SUCCESS",
      sandboxId: "sandbox-a",
      cleanedAt: "2026-11-18",
    }),
  ).toBe("Deleted");
  expect(
    sandboxLifecycle({
      status: "FAILED",
      sandboxId: "sandbox-a",
      cleanedAt: null,
    }),
  ).toBe("Cleanup pending");
  expect(
    sandboxLifecycle({ status: "FAILED", sandboxId: null, cleanedAt: null }),
  ).toBe("Not created");
  expect(
    sandboxLifecycle({ status: "QUEUED", sandboxId: null, cleanedAt: null }),
  ).toBe("Queued");
  expect(
    sandboxLifecycle({
      status: "PROVISIONING",
      sandboxId: null,
      cleanedAt: null,
    }),
  ).toBe("Provisioning");
  expect(
    sandboxLifecycle({
      status: "RUNNING",
      sandboxId: "sandbox-a",
      cleanedAt: null,
    }),
  ).toBe("In use");
});
