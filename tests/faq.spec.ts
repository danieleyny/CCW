/**
 * FAQ: the search box over the questions.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/faq.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

for (const [width, height] of [[390, 844], [1180, 820]]) {
  test(`typing narrows the list, and one match opens itself, at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/faq")
    const box = page.getByRole("textbox", { name: "Search the questions" })
    const shown = page.locator("[class*=fold]:not([data-out]) details")
    await expect(shown).toHaveCount(14)
    // Questions can be read without scrolling.
    expect(await shown.first().evaluate((node) => node.getBoundingClientRect().bottom < innerHeight)).toBe(true)

    await box.fill("references")
    await expect(shown).toHaveCount(1)
    await expect(shown.locator("mark")).toHaveText("references")
    await expect(shown.locator("p")).toBeVisible()
    await expect(page.getByRole("status").filter({ hasText: "answer" })).toHaveText("1 answer")

    await page.getByRole("button", { name: "Clear the search" }).click()
    await expect(shown).toHaveCount(14)
    await expect(page.locator("details[open]")).toHaveCount(0)

    await page.getByRole("button", { name: "Cost", exact: true }).click()
    await expect(box).toHaveValue("Cost")
    await expect(shown.first()).toContainText("$1,000, paid once")

    // Every example the box suggests has to lead somewhere.
    for (const example of ["how long does it take", "sealed arrest", "cost", "I live outside NYC"]) {
      await box.fill(example)
      await expect(shown.first()).toBeVisible()
      expect(await shown.count()).toBeLessThan(4)
    }

    await box.fill("zebra")
    await expect(shown).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Ask our team" })).toHaveAttribute("href", "/contact")
    await box.press("Escape")
    await expect(shown).toHaveCount(14)
    await expect(page.locator(".site-header")).toHaveAttribute("data-tone", "light")
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test("every answer is in the page before any script runs, and the scan is clean", async ({ page, request }) => {
  const html = await (await request.get("/faq")).text()
  expect(html).toContain("16 hours of in-person classroom instruction")
  expect(html).not.toContain("membership tier")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/faq")
  for (const text of ["", "arrest", "zebra"]) {
    await page.getByRole("textbox", { name: "Search the questions" }).fill(text)
    const { violations } = await new AxeBuilder({ page }).include("main").analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
  }
})
