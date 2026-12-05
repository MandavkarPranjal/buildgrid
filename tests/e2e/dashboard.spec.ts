import { test, expect, request } from "@playwright/test";
test("register, create project, edit pipeline, inspect history, and manage teammates", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Demo engineer");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`e2e-${Date.now()}@example.com`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("test-password-123456");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create a project" }).click();
  await page.getByLabel("Project name").fill("E2E project");
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "E2E project" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pipeline configuration" }),
  ).toBeVisible();
  await expect(page.locator(".monaco-editor")).toBeVisible();
  await page.getByRole("textbox", { name: "Editor content" }).focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(
    JSON.stringify({
      version: 1,
      name: "Edited E2E pipeline",
      runtime: "bun",
      timeoutMinutes: 5,
      steps: [{ name: "Test", run: "bun test" }],
      artifacts: [],
    }),
  );
  const save = page.getByRole("button", { name: "Save pipeline" });
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/pipeline") && r.request().method() === "PUT",
  );
  await save.click();
  expect((await saved).status()).toBe(200);
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "var/dashboard-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "var/dashboard-mobile.png", fullPage: true });
  await page.getByRole("link", { name: "Build history" }).click();
  await expect(
    page.getByRole("heading", { name: "Your first build starts here" }),
  ).toBeVisible();
  // Exercise filtering with explicit network fixtures; no jobs are queued.
  const userProjects = await (await page.request.get("/api/projects")).json();
  const projectId = userProjects[0].id;
  const fixture = {
    projectId,
    projectName: "E2E project",
    commitSha: "a".repeat(40),
    branch: "main",
    createdAt: "2026-11-18T10:00:00Z",
    startedAt: "2026-11-18T10:00:01Z",
    finishedAt: "2026-11-18T10:00:05Z",
    estimatedCost: 0,
  };
  await page.route(/\/api\/builds$/, (route) =>
    route.fulfill({
      json: [
        { ...fixture, id: "fixture-success", status: "SUCCESS" },
        {
          ...fixture,
          id: "fixture-failed",
          branch: "feature/auth",
          status: "FAILED",
        },
      ],
    }),
  );
  await page.goto("/builds");
  await expect(page.getByRole("row")).toHaveCount(3);
  await page.getByLabel("Filter build status").selectOption("FAILED");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByLabel("Search builds").fill("missing-commit");
  await expect(
    page.getByRole("heading", { name: "No matching builds" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("row")).toHaveCount(3);
  await page.unroute(/\/api\/builds$/);

  // Sandbox provisioning is intercepted so this workflow never consumes cloud credits.
  const projectDetail = await (
    await page.request.get(`/api/projects/${projectId}`)
  ).json();
  const detailUrl = new RegExp(`/api/projects/${projectId}$`);
  const createUrl = new RegExp(`/api/projects/${projectId}/builds$`);
  const sandboxUrl = /\/api\/sandboxes$/;
  let queuedSandbox = false;
  await page.route(detailUrl, (route) =>
    route.fulfill({
      json: {
        ...projectDetail,
        repository: {
          url: "https://github.com/oven-sh/bun",
          branch: "main",
          approved: true,
          polling: false,
        },
      },
    }),
  );
  await page.route(sandboxUrl, (route) =>
    route.fulfill({
      json: queuedSandbox
        ? [
            {
              ...fixture,
              buildId: "sandbox-test-build",
              status: "QUEUED",
              sandboxId: null,
              cleanedAt: null,
            },
          ]
        : [],
    }),
  );
  await page.route(createUrl, (route) => {
    queuedSandbox = true;
    return route.fulfill({ status: 201, json: { id: "sandbox-test-build" } });
  });
  await page.goto("/sandboxes");
  await expect(
    page.getByRole("heading", { name: "Create build sandbox" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No sandbox runs yet" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create sandbox & run build" })
    .click();
  await expect(page.getByRole("status")).toContainText("Build queued");
  await expect(
    page.getByRole("link", { name: "View build", exact: true }),
  ).toHaveAttribute("href", "/builds/sandbox-test-build");
  expect(queuedSandbox).toBe(true);
  await page.route(/\/api\/projects$/, (route) =>
    route.fulfill({
      json: userProjects.map((p: { id: string }) => ({ ...p, role: "VIEWER" })),
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Create sandbox & run build" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Your Viewer role can inspect sandbox history.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.unroute(/\/api\/projects$/);
  await page.unroute(detailUrl);
  await page.unroute(createUrl);
  await page.unroute(sandboxUrl);
  await page.goto("/team");
  const teammateEmail = `teammate-${Date.now()}@example.com`;
  const teammateClient = await request.newContext({
    baseURL: "http://localhost:3000",
  });
  try {
    const registered = await teammateClient.post("/api/auth/sign-up/email", {
      headers: { origin: "http://localhost:3000" },
      data: {
        name: "Test teammate",
        email: teammateEmail,
        password: "teammate-password-12345",
      },
    });
    expect(registered.status()).toBe(200);
  } finally {
    await teammateClient.dispose();
  }
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Add teammate", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Teammate email")
    .fill(`unknown-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Add teammate", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Teammate must register first" }),
  ).toBeVisible();
  await page.getByLabel("Teammate email").fill(teammateEmail.toUpperCase());
  await page.getByLabel("Project role").selectOption("VIEWER");
  await page.getByRole("button", { name: "Add teammate", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Teammate added. Project access is active.",
  );
  const member = page
    .locator(".team-member")
    .filter({ hasText: teammateEmail });
  await expect(member).toBeVisible();
  await page
    .getByLabel(`Role for ${teammateEmail}`, { exact: true })
    .selectOption("DEVELOPER");
  await expect(page.getByRole("status")).toHaveText("Teammate role updated.");
  await page
    .getByRole("button", { name: `Remove ${teammateEmail}`, exact: true })
    .click();
  await expect(member).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText(
    "Teammate removed from this project.",
  );
});
