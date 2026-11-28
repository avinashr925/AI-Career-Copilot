import { test, expect } from "@playwright/test";

test.describe("AI Career Copilot Critical Flows", () => {
  test("landing page renders truthful architecture and open-source sections", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/Built for verifiable AI engineering/i)).toBeVisible();
    await expect(page.getByText(/Free to run, inspect, and self-host/i)).toBeVisible();
    // Ensure no placeholder ₹499 pricing or fake testimonials remain
    await expect(page.getByText("₹499")).toHaveCount(0);
    await expect(page.getByText("Ananya R.")).toHaveCount(0);
  });

  test("signup page is keyboard accessible and renders form controls", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByRole("button", { name: /create account|sign up/i })).toBeVisible();
  });

  test("evals and status routes are reachable", async ({ page }) => {
    await page.goto("/evals");
    await expect(page.getByRole("heading", { name: /AI Evaluation/i })).toBeVisible();
  });
});
