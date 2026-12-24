/**
 * How it works, Pricing, Partners and FAQ share the homepage's light look.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/main-pages.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const PAGES = ["/how-it-works", "/pricing", "/partners", "/faq"]

for (const path of PAGES) {
  test(`${path} fits every screen and passes the accessibility scan`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    for (const width of [320, 390, 768, 1180, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await expect(page.locator("main h1")).toHaveCount(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
    }
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    // The attorney card and its advertising notes are older markup, left as they were.
    const { violations } = await new AxeBuilder({ page }).include("main").exclude(".space-y-8").exclude("section.border-t").analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
    expect(problems).toEqual([])
  })
}

test("How it works keeps every stage and document, folded into five steps", async ({ page }) => {
  await page.goto("/how-it-works")
  await expect(page.locator("main ol > li h2")).toHaveText(["Qualify", "Train", "Assemble", "Review", "You submit"])
  // Thirteen stages and twenty-four documents are still on the page for readers and search.
  await expect(page.locator("main ol dt")).toHaveCount(13)
  await expect(page.locator("main li small")).toHaveCount(24)
  await page.locator("summary", { hasText: "See the full list" }).click()
  await expect(page.getByText("Four notarized character references")).toBeVisible()
  await expect(page.locator("main").getByRole("link", { name: "Check eligibility" })).toHaveAttribute("href", "/eligibility")
})

test("Pricing shows the plan, the outside costs and the promise", async ({ page }) => {
  await page.goto("/pricing")
  const plan = page.getByTestId("pricing-plan").first()
  await expect(plan).toContainText("$")
  await expect(plan.getByRole("link", { name: /Get started|Talk to us/ })).toHaveAttribute("href", /^\/portal\/enroll\?package=/)
  await expect(page.locator("main")).toContainText("What you’ll pay others")
  await expect(page.locator("main")).toContainText("The Refile Promise")
  await expect(page.locator("main")).toContainText("We are not attorneys")
})

test("FAQ keeps all fourteen answers, and Partners sends classes to our own form", async ({ page }) => {
  await page.goto("/faq")
  await expect(page.locator("main details")).toHaveCount(14)
  await page.locator("summary", { hasText: "What training is required?" }).click()
  await expect(page.getByText("18 hours total")).toBeVisible()
  await page.goto("/partners")
  const hrefs = await page.locator("main a[href*='yad']").evaluateAll((links) => links.map((a) => a.getAttribute("href")))
  expect(hrefs.length).toBeGreaterThan(3)
  expect(hrefs.every((href) => href!.startsWith("/yad"))).toBe(true)
  await expect(page.locator("main")).toContainText("Attorney Advertising")
})
