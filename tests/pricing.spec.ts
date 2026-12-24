/**
 * Pricing: the receipt that prints as you scroll.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/pricing.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

test("shows the plan, every outside cost, the promise and the legal note", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/pricing")
  const plan = page.getByTestId("pricing-plan").first()
  await expect(plan).toContainText("$")
  await expect(plan.getByRole("link", { name: /Get started|Talk to us/ })).toHaveAttribute("href", /^\/portal\/enroll\?package=/)
  const receipt = page.locator("[data-paper]")
  for (const line of ["NYPD application", "Fingerprint", "Paid to the City", "Paid to your instructor", "Paid to the notary"]) {
    await expect(receipt).toContainText(line)
  }
  await expect(page.locator("main")).toContainText("The Refile Promise")
  await expect(page.locator("main")).toContainText("We are not attorneys")
  await expect(page.locator("main").getByRole("link", { name: /Check in 2 minutes/ })).toHaveAttribute("href", "/eligibility")
  const { violations } = await new AxeBuilder({ page }).include("main").analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
})

for (const [width, height] of [[390, 844], [1180, 820]]) {
  test(`the receipt prints to the end and is stamped at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/pricing")
    const receipt = page.locator("[data-live]")
    await expect(receipt).toBeVisible()
    const total = page.locator("[data-total]")
    const written = await total.evaluate((node) => node.textContent)
    await page.locator("[data-paper]").evaluate((paper) => scrollBy(0, paper.getBoundingClientRect().bottom - innerHeight * 0.6))
    await expect(receipt).toHaveAttribute("data-done", "", { timeout: 8_000 })
    // The total counts up to the real figure, whatever it is.
    await expect(total).not.toHaveText(written!)
    await expect(total).toHaveText(/\$[1-9][\d,]*/)
    await page.waitForTimeout(1_200)
    await expect(total).toHaveText(/^\$\d,\d{3}.\d,\d{3}$/)
    await expect(page.locator(".site-header")).toHaveAttribute("data-tone", "light")
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}
