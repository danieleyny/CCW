/**
 * Our Partners: the switchboard.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/partners.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const LINES = [
  ["I need my carry class", "YAD Tactical Academy", "/yad"],
  ["I want it taught at my place", "YAD Tactical Academy", "/yad?train=yours"],
  ["I want to carry in New Jersey", "YAD Tactical Academy", "/yad"],
  ["I was denied", "Ethan A. Brecher, Esq.", "/ethanbrecher/consultation"],
  ["My application is stuck", "Ethan A. Brecher, Esq.", "/ethanbrecher/consultation"],
  ["I have an old arrest", "Ethan A. Brecher, Esq.", "/ethanbrecher/consultation"],
] as const

for (const [width, height] of [[390, 844], [1180, 820]]) {
  test(`every line connects to the right partner at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/partners")
    const card = page.locator("[class*=card]").filter({ has: page.locator("[class*=slip]") })
    for (const [need, name, href] of [...LINES.slice(1), LINES[0]]) {
      const line = page.getByRole("button", { name: need })
      await line.click()
      await expect(line).toHaveAttribute("aria-pressed", "true")
      await expect(card).not.toHaveAttribute("data-calling", "", { timeout: 6_000 })
      await expect(card.getByRole("heading", { name })).toBeVisible()
      await expect(card.getByRole("link").first()).toHaveAttribute("href", href)
      // Its own lamp and the partner's lamp, and no others.
      await expect(page.locator("[data-lamp][data-on]")).toHaveCount(2)
    }
    await expect(page.locator(".site-header")).toHaveAttribute("data-tone", "light")
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test("a second tap mid-flight still lands on the last line tapped", async ({ page }) => {
  await page.goto("/partners")
  for (const need of ["I was denied", "I want it taught at my place", "I have an old arrest"]) {
    await page.getByRole("button", { name: need }).click()
    await page.waitForTimeout(180)
  }
  await expect(page.locator("[class*=slip] h2")).toHaveText("Ethan A. Brecher, Esq.", { timeout: 6_000 })
  await expect(page.locator("[class*=slip] [class*=answer]")).toContainText("sealed or dismissed")
  await expect(page.locator("[data-lamp][data-on]")).toHaveCount(2)
})

test("keeps the legal notes, never links to YAD's own site, and reads well with less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/partners")
  const main = page.locator("main")
  for (const text of [
    "not a law firm",
    "you pay them directly",
    "We receive no share of his fees",
    "Attorney Advertising. Prior results do not guarantee a similar outcome.",
    "We are not attorneys",
    "Gun License NYC partners with Ethan A. Brecher",
  ]) {
    await expect(main).toContainText(text)
  }
  expect(await main.locator('a[href*="yadtactical"]').count()).toBe(0)
  await page.getByRole("button", { name: "I was denied" }).click()
  await expect(page.locator("[class*=slip] h2")).toHaveText("Ethan A. Brecher, Esq.")
  for (const fold of await main.locator("details summary").all()) await fold.click()
  const { violations } = await new AxeBuilder({ page }).include("main").analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
})
