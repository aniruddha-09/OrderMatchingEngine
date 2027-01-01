import { expect, test } from "@playwright/test";

async function loginDemo(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Enter terminal" }).click();
  await page.waitForURL(/\/(terminal|onboarding)/, { timeout: 15000 });
  await expect(page.getByText("Market depth")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("Available")).toBeVisible();
}

test("signup and onboarding", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Trader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Password1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Onboarding")).toBeVisible({ timeout: 15000 });
  await page.getByLabel("Display name").fill("E2E Trader");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Enter terminal" }).click();
  await expect(page.getByText("Watchlist")).toBeVisible({ timeout: 15000 });
});

test("demo terminal loads", async ({ page }) => {
  await loginDemo(page);
  await expect(page.getByText("RELIANCE").first()).toBeVisible();
});

test("place a resting limit order", async ({ page }) => {
  await loginDemo(page);
  await page.locator("select").first().selectOption("LIMIT");
  await page.getByRole("spinbutton", { name: "Price" }).fill("1300.00");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("1");
  await page.getByRole("button", { name: "BUY RELIANCE" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("BUY 1 RELIANCE NEW")).toBeVisible({ timeout: 15000 });
});

test("crossing order fills and updates portfolio", async ({ page }) => {
  await loginDemo(page);
  await page.locator("select").first().selectOption("MARKET");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("1");
  await page.getByRole("button", { name: "BUY RELIANCE" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.goto("/portfolio");
  await expect(page.getByText("Equity curve")).toBeVisible();
  await expect(page.getByText("RELIANCE").first()).toBeVisible();
});

test("cancel an order", async ({ page }) => {
  await loginDemo(page);
  await page.locator("select").first().selectOption("LIMIT");
  await page.getByRole("spinbutton", { name: "Price" }).fill("1295.00");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("1");
  await page.getByRole("button", { name: "BUY RELIANCE" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("button", { name: "Cancel" }).first()).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Cancel" }).first().click();
  await expect(page.getByText("Order cancelled")).toBeVisible();
});
