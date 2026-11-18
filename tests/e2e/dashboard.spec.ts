import { test, expect } from "@playwright/test";
test("register, create project, edit pipeline, and inspect empty history", async ({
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
});
