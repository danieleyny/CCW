/**
 * Create account, sign in and password reset: the key and the lock.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/account-pages.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const button = (page: Page, name: string) => page.locator("main").getByRole("button", { name, exact: true })

for (const [width, height] of [
  [390, 844],
  [390, 664],
  [820, 1180],
  [1180, 820],
  [1440, 900],
]) {
  test(`create account fits and shows the key at ${width} by ${height}`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/auth/sign-up")
    await expect(page.locator('canvas[data-ready="cut"]')).toBeVisible()
    await page.getByLabel("Full name").fill("Dana Rivera")
    await page.getByLabel("Email").fill("dana@example.com")
    await page.locator("#password").fill("not-a-real-one-1")
    await expect(button(page, "Create my account")).toBeInViewport({ ratio: 0.9 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    // Drawn at the shape it is shown, so the wheel stays round.
    const stretch = await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const { paddingTop, paddingLeft } = getComputedStyle(canvas)
      const shown = (canvas.clientWidth - 2 * parseFloat(paddingLeft)) / (canvas.clientHeight - 2 * parseFloat(paddingTop))
      return canvas.width / canvas.height / shown
    })
    expect(Math.abs(stretch - 1)).toBeLessThan(0.01)
    expect(problems).toEqual([])
  })
}

test("the name and email from the eligibility check are already filled in", async ({ page }) => {
  await page.goto("/faq")
  await page.evaluate(() => sessionStorage.setItem("carry_signup_prefill", JSON.stringify({ name: "Dana Rivera", email: "dana@example.com" })))
  await page.goto("/auth/sign-up")
  await expect(page.getByLabel("Full name")).toHaveValue("Dana Rivera")
  await expect(page.getByLabel("Email")).toHaveValue("dana@example.com")
})

test("sign-in shows the lock, and the links between the pages swap the picture", async ({ page }) => {
  await page.goto("/auth/login")
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible()
  await expect(page.locator('canvas[data-ready="lock"]')).toBeVisible()
  await page.getByRole("link", { name: "Forgot password?" }).click()
  await expect(page.getByRole("heading", { name: "Lost your key?" })).toBeVisible()
  await expect(page.locator('canvas[data-ready="cut"]')).toBeVisible()
  await page.getByRole("link", { name: "Back to sign in" }).click()
  await page.getByRole("link", { name: "Create an account" }).click()
  await expect(page.getByRole("heading", { name: "Let’s cut your key." })).toBeVisible()
})

test("passwords can be shown and hidden, and never leave the field", async ({ page }) => {
  await page.goto("/auth/sign-up")
  const password = page.locator("#password")
  await password.fill("not-a-real-one-1")
  await expect(password).toHaveAttribute("type", "password")
  await page.getByRole("button", { name: "Show password" }).click()
  await expect(password).toHaveAttribute("type", "text")
  await page.getByRole("button", { name: "Hide password" }).click()
  await expect(password).toHaveAttribute("type", "password")
  expect(await page.locator("canvas").evaluate((canvas) => canvas.outerHTML)).not.toContain("not-a-real")
})

test.describe("with an account", () => {
  test.skip(!process.env.FAKE_SUPABASE, "needs the stand-in database")
  test.beforeEach(async () => {
    await fetch("http://127.0.0.1:54321/__tables", {
      method: "PUT",
      body: JSON.stringify({
        profiles: [{ id: "user-1", role: "client", full_name: "Dana Rivera" }],
        clients: [{ id: "client-1", profile_id: "user-1", full_name: "Dana Rivera", email: "test@example.test", track: "resident" }],
        cases: [{ id: "case-1", client_id: "client-1", stage: "lead", status: "active", service_mode: null, brand: "gln", brand_origin: "gln", application_type: "concealed_carry", created_at: "2026-12-24T00:00:00Z" }],
      }),
    })
  })

  test("creating one leads into the portal", async ({ page }) => {
    await page.goto("/auth/sign-up")
    await page.getByLabel("Full name").fill("Dana Rivera")
    await page.getByLabel("Email").fill("dana@example.com")
    await page.locator("#password").fill("not-a-real-one-1")
    await button(page, "Create my account").click()
    await expect(page).toHaveURL(/\/portal/)
  })

  test("the wrong password says so and keeps what was typed; the right one signs in", async ({ page }) => {
    await page.goto("/auth/login")
    await page.getByLabel("Email").fill("dana@example.com")
    await page.locator("#password").fill("the-wrong-key")
    await button(page, "Sign in").click()
    await expect(page.locator("main").getByRole("alert")).toContainText("incorrect")
    await expect(page.getByLabel("Email")).toHaveValue("dana@example.com")
    await page.locator("#password").fill("not-a-real-one-1")
    await button(page, "Sign in").click()
    await expect(page).toHaveURL(/\/portal/)
  })
})

test("keeps the return address, and says when someone was signed out", async ({ page }) => {
  await page.goto("/auth/login?redirect=/portal/documents&loggedout=1")
  await expect(page.locator('input[name="redirect"]')).toHaveValue("/portal/documents")
  await expect(page.getByRole("status")).toContainText("signed out")
})

for (const path of ["/auth/sign-up", "/auth/login", "/auth/forgot-password", "/auth/reset-password"]) {
  test(`${path} is readable and works without motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    await expect(page.locator("canvas[data-ready]")).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
  })
}
