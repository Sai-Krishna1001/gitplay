import { expect, test } from "@playwright/test";

const routes = [
  "/",
  "/playground",
  "/learn",
  "/learn/git-mental-model",
  "/scenarios",
  "/scenarios/revert-a-bad-release",
  "/challenges",
  "/challenges/first-commit",
  "/collaboration",
  "/reference",
  "/achievements",
  "/interview",
];

for (const route of routes) {
  test(`renders ${route}`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("main")).toBeVisible();
    if (route !== "/playground") {
      await expect(page.locator("h1").first()).toBeVisible();
    }
    await expect(page.locator("[data-hydrated='true']")).toHaveCount(1);
    expect(pageErrors).toEqual([]);
  });
}

test("completes the first-commit challenge through the real terminal", async ({ page }) => {
  await page.goto("/challenges/first-commit", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Fresh repository, first commit" })).toBeVisible();

  const terminal = page.locator(".xterm-helper-textarea").first();
  await terminal.click();

  for (const command of [
    "git init",
    "echo '# TaskFlow' > README.md",
    "git add README.md",
    'git commit -m "docs: add readme"',
  ]) {
    await page.keyboard.type(command);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(120);
  }

  await page.getByRole("button", { name: /run checks/i }).first().click();
  await expect(page.getByText("Challenge solved. Your progress has been saved.")).toBeVisible();
});

test("searches the command reference", async ({ page }) => {
  await page.goto("/reference", { waitUntil: "networkidle" });
  const search = page.getByRole("searchbox", { name: "Search" });
  await search.fill("rebase");
  await expect(page.getByText(/result/i).first()).toBeVisible();
  await expect(page.getByText("git rebase").first()).toBeVisible();
});
