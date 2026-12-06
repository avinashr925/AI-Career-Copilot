import { test, expect } from "@playwright/test";

test.describe("AI Career Copilot Critical Flows", () => {
  test("public landing, status, privacy, and auth routes render cleanly without fake marketing data", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/Powered by genuine intelligence/i)).toBeVisible();
    await expect(page.getByText("₹499")).toHaveCount(0);
    await expect(page.getByText("13,542 Live Jobs Indexed")).toHaveCount(0);
    await expect(page.getByText("Ananya R.")).toHaveCount(0);

    await page.goto("/status");
    await expect(page.getByRole("heading", { name: /System Status/i })).toBeVisible();
    await expect(page.getByText(/Backend & MongoDB/i)).toBeVisible();
    await expect(page.getByText(/LLM Provider Mode/i)).toBeVisible();

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /Data Privacy & Account Deletion/i })).toBeVisible();

    await page.goto("/signup");
    await expect(page.getByRole("button", { name: /sign up|create account/i })).toBeVisible();

    await page.goto("/login");
    const googleBtn = page.getByRole("link", { name: /Continue with Google/i });
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toHaveAttribute("href", /\/api\/v1\/auth\/google$/);

    await page.goto("/auth/callback?oauthError=Google+sign-in+was+cancelled");
    await expect(page.getByText("Google Sign-In Failed")).toBeVisible();
  });

  test("complete authenticated user lifecycle: signup -> login -> onboarding -> dashboard reload -> resume & jobs -> privacy delete", async ({ page }) => {
    const email = `e2e_${Date.now()}@example.com`;
    const password = "Password123!";

    // 1. Register via UI
    await page.goto("/signup");
    await page.locator("#signup-name").fill("E2E Candidate");
    await page.locator("#signup-email").fill(email);
    await page.locator("#signup-password").fill(password);
    await page.getByRole("button", { name: /sign up/i }).click();
    await expect(page.getByText(/Account created|verify/i)).toBeVisible();

    // 2. Login via UI (in non-SMTP test/dev mode, registration auto-verifies email)
    await page.goto("/login");
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/onboarding|\/dashboard/, { timeout: 15000 });

    // Confirm sensitive token is NOT stored in localStorage
    const storedToken = await page.evaluate(() => localStorage.getItem("accessToken"));
    expect(storedToken).toBeNull();

    // 3. Complete 4-step Onboarding if on /onboarding
    if (page.url().includes("/onboarding")) {
      await page.setInputFiles("#onboardingResumeInput", {
        name: "e2e_resume.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "E2E Candidate\nSummary\nSenior Backend Engineer with Python, TypeScript, and PostgreSQL.\nSkills: Python, TypeScript, PostgreSQL"
        ),
      });
      await page.getByRole("button", { name: /Upload & Parse Resume/i }).click();
      await expect(page.getByText(/Target Role & Career Direction/i)).toBeVisible({ timeout: 15000 });

      await page.locator("#ob-target-role").fill("Backend Engineer");
      await page.getByRole("button", { name: /Next Step/i }).click();
      await expect(page.getByText(/Education & Links/i)).toBeVisible();

      await page.getByRole("button", { name: /Next Step/i }).click();
      await expect(page.getByText(/Skills, Languages & Preferences/i)).toBeVisible();
      await expect(page.getByText(/AI-extracted suggestion:/i)).toBeVisible();
      await page.getByRole("button", { name: /Hands-on coding/i }).click();

      await page.getByRole("button", { name: /Complete Setup/i }).click();
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    }

    // 4. Verify cookie-based reload persistence (session survives hard reload without localStorage token)
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await expect(page.getByText(/Good (morning|afternoon|evening), E2E/i)).toBeVisible();

    // 5. Navigate to Resumes workspace & verify parsed resume is listed
    await page.goto("/resumes");
    await expect(page.getByText("e2e_resume.txt")).toBeVisible({ timeout: 10000 });

    // 6. Navigate to Copilot -> test Markdown rendering (no literal **) & Resume RAG abstention
    await page.goto("/copilot");
    const chatInput = page.getByPlaceholder(/Ask the agent/i);
    await chatInput.fill("Give me a career summary table");
    await page.locator("form button[type='submit'], button:has(svg.lucide-send)").first().click();
    // Wait for rendered bold/table output from MarkdownRenderer (and assert raw ** never leaks)
    await expect(page.locator(".cc-markdown strong").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".cc-markdown")).not.toContainText("**");

    // Switch to Resume RAG mode -> query resume & test abstention
    await page.getByRole("button", { name: /Resume RAG/i }).click();
    await page.getByPlaceholder(/Ask questions about your indexed resume/i).fill("What programming skills are in my resume?");
    await page.locator("button:has(svg.lucide-send)").first().click();
    await expect(page.getByText(/Python|TypeScript/i).first()).toBeVisible({ timeout: 15000 });

    await page.getByPlaceholder(/Ask questions about your indexed resume/i).fill("What is my driver's license number?");
    await page.locator("button:has(svg.lucide-send)").first().click();
    await expect(page.getByText(/Not found in your resume/i).first()).toBeVisible({ timeout: 15000 });

    // 7. Navigate to Jobs Discovery & Tracker tab -> verify no fake salary band & add tracked application
    await page.goto("/jobs");
    await expect(page.getByText("Competitive Tech Band")).toHaveCount(0);
    await page.getByRole("button", { name: /Application Kanban/i }).click();
    await page.getByRole("button", { name: /Add Application/i }).click();
    await page.getByPlaceholder("e.g. Stripe").fill("Acme Systems");
    await page.getByPlaceholder("e.g. Backend Engineer Intern").fill("Platform Engineer");
    await page.getByRole("button", { name: /Add to Pipeline/i }).click();
    await expect(page.getByText("Acme Systems", { exact: true })).toBeVisible({ timeout: 10000 });

    // 8. Navigate to GitHub & Interview pages
    await page.goto("/github");
    await expect(page.getByRole("heading", { name: /GitHub Intelligence/i })).toBeVisible();

    await page.goto("/interview");
    await page.getByRole("button", { name: /HR & Culture Fit/i }).click();
    await page.getByRole("button", { name: /Start Interactive Mock Session/i }).click();
    await expect(page.getByText(/Question 1 of/i)).toBeVisible({ timeout: 10000 });

    // 9. Delete account cleanly via /privacy GDPR deletion UI
    await page.goto("/privacy");
    await page.getByPlaceholder("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: /Delete Everything/i }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 15000 });
  });
});
