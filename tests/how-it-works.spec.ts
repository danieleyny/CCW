/**
 * How it works: the case file that fills as you scroll.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/how-it-works.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

test("keeps every stage and document, folded into five steps", async ({ page }) => {
  await page.goto("/how-it-works")
  await expect(page.locator("main h1")).toHaveText("We build your file. You sign and send.")
  await expect(page.locator("main ol > li h2")).toHaveText(["Qualify", "Train", "Assemble", "Review", "You submit"])
  await expect(page.locator("main ol dt")).toHaveCount(13)
  await expect(page.locator("main details li small")).toHaveCount(23)
  await page.locator("summary", { hasText: "See the full list" }).click()
  await expect(page.getByText("Four notarized character references, at least two not family")).toBeVisible()
  await expect(page.locator("main").getByRole("link", { name: "Check eligibility" })).toHaveAttribute("href", "/eligibility")
  await expect(page.locator("main")).toContainText("The Refile Promise")
  await expect(page.locator("main")).toContainText("We are not attorneys")
})

for (const [width, height] of [[390, 844], [1180, 820]]) {
  test(`the folder fills, then seals, at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/how-it-works")
    const file = page.locator("[data-live]")
    await expect(file).toBeVisible()
    await expect(page.locator("[data-doc][data-in]")).toHaveCount(0)
    for (let n = 1; n <= 5; n++) {
      await page.locator("[data-step]").nth(n - 1).evaluate((step) => scrollBy(0, Math.max(10 - scrollY, step.getBoundingClientRect().top - innerHeight * 0.5)))
      await expect(page.locator("[data-doc][data-in]")).toHaveCount(n)
      await expect(page.locator("[class*=count] [data-count]")).toHaveText(`${n} of 5 in your file`)
      // The folder stays on screen while the steps pass.
      await expect(page.locator("[data-doc]").first()).toBeInViewport()
    }
    await page.locator("[data-end]").evaluate((end) => scrollBy(0, end.getBoundingClientRect().top - innerHeight * 0.4))
    await expect(file).toHaveAttribute("data-sealed", "")
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

for (const height of [640, 720, 900, 1080]) {
  test(`on a computer the whole folder holds still while the papers land, ${height}px tall`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height })
    await page.goto("/how-it-works")
    const folder = page.locator("[class*=stage]").first()
    const seen = async () => {
      const box = (await folder.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(76)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      return Math.round(box.y)
    }
    await seen()
    const places = new Set<number>()
    for (let n = 1; n <= 5; n++) {
      await page.locator("[data-step]").nth(n - 1).evaluate((step) => scrollBy({ top: Math.max(10 - scrollY, step.getBoundingClientRect().top - innerHeight * 0.5), behavior: "instant" }))
      await expect(page.locator("[data-doc][data-in]")).toHaveCount(n)
      places.add(await seen())
    }
    expect(places.size).toBeLessThanOrEqual(2)
    await page.locator("[data-end]").evaluate((end) => scrollBy({ top: end.getBoundingClientRect().top - innerHeight * 0.55, behavior: "instant" }))
    await expect(page.locator("[data-live]")).toHaveAttribute("data-sealed", "")
    await seen()
  })
}

test("papers land one by one when someone scrolls past several steps at once", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.goto("/how-it-works")
  await expect(page.locator("[data-live]")).toBeVisible()
  await page.evaluate(() => {
    const seen: number[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => seen.push(document.querySelectorAll("[data-doc][data-in]").length)).observe(document.querySelector("[data-live]")!, { subtree: true, attributeFilter: ["data-in"] })
  })
  await page.locator("[data-step]").nth(4).evaluate((step) => scrollBy({ top: step.getBoundingClientRect().top - 300, behavior: "instant" }))
  await expect(page.locator("[data-doc][data-in]")).toHaveCount(5)
  expect(await page.evaluate(() => [...new Set((window as unknown as { seen: number[] }).seen)])).toEqual([1, 2, 3, 4, 5])
})

test("the nav bar stays light, and the page is complete without motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/how-it-works")
  await page.evaluate(() => scrollBy(0, 600))
  await expect(page.locator(".site-header")).toHaveAttribute("data-tone", "light")
  await expect(page.locator("[class*=count] [data-count]")).toHaveText("5 of 5 in your file")
  const { violations } = await new AxeBuilder({ page }).include("main").analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
})

test("on a phone the folder folds down out of the way, then opens up to be sealed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/how-it-works")
  const folder = page.locator("[class*=stage]").first()
  const bottom = () => folder.evaluate((node) => node.getBoundingClientRect().bottom)
  await page.locator("[data-step]").nth(2).evaluate((step) => scrollBy({ top: step.getBoundingClientRect().top - 420, behavior: "instant" }))
  await expect.poll(bottom).toBeLessThan(844 * 0.28)
  await expect(page.locator("[data-now]")).not.toHaveText("")
  await page.locator("[data-end]").evaluate((end) => scrollBy({ top: end.getBoundingClientRect().top - 560, behavior: "instant" }))
  await expect.poll(bottom).toBeGreaterThan(844 * 0.36)
})
