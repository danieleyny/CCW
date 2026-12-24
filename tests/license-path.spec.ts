/**
 * The license path: the YAD section on the homepage and the classes page.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/license-path.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

async function reach(page: Page, path = "/") {
  await page.goto(path)
  const section = page.locator("#training")
  // Pictures above it can still push the section down, so keep it in view.
  await expect(async () => {
    await section.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }))
    await expect(section).toHaveAttribute("data-step", "4", { timeout: 4_000 })
  }).toPass({ timeout: 25_000 })
  return section
}

for (const width of [320, 360, 390, 430, 768, 900, 1024, 1180, 1440, 1920]) {
  test(`fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const section = await reach(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const out = await section.evaluate((node) =>
      [...node.querySelectorAll("h2, p, b, span, a")]
        .filter((item) => item.textContent)
        .map((item) => ({ text: item.textContent, box: item.getBoundingClientRect() }))
        .filter(({ box }) => box.left < 0 || box.right > innerWidth)
        .map(({ text }) => text),
    )
    expect(out).toEqual([])
    if (width >= 360 && width <= 430) expect((await section.boundingBox())!.height).toBeLessThan(990)
  })
}

test("keeps every lead on our own form", async ({ page }) => {
  const section = await reach(page)
  const links = await section.locator("a").evaluateAll((all) => all.map((link) => link.getAttribute("href")))
  expect(links).toEqual(["/yad?train=fidi", "/yad?train=midwood", "/yad?train=longbranch", "/yad?train=yours", "/yad"])
  await expect(page.getByText(/announced soon/i)).toHaveCount(0)
})

for (const path of ["/", "/instructors"]) {
  test(`${path} passes the accessibility scan`, async ({ page }) => {
    await reach(page, path)
    const { violations } = await new AxeBuilder({ page }).include("#training").analyze()
    expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html.slice(0, 90))])).toEqual([])
  })
}

test("is complete without motion", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const page = await context.newPage()
  await page.goto("/")
  await expect(page.locator("#training")).toHaveAttribute("data-step", "4")
  await context.close()
})

test("a chosen place is answered once, and can still be changed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/yad?train=midwood")
  await page.locator(".yad[data-ready]").waitFor()
  const tap = (name: string | RegExp) => page.locator(".s.on.in").getByRole("button", { name }).click()
  // No welcome screen: they already said yes on the homepage.
  await expect(page.locator(".s.on.in :is(h1, h2)")).toHaveText("Where do you want to carry?")
  await expect(page.locator("#yad-at")).toHaveText("Training in Brooklyn")
  await tap("New York City")
  await tap(/^Yes/)
  await tap(/A carry class/)
  await tap(/Just me/)
  await expect(page.locator("#yad-summary")).toHaveText("Just me. Brooklyn.")
  await tap("Change")
  await tap(/Two of us/)
  await expect(page.locator(".s.on.in :is(h1, h2)")).toHaveText("Where should we train you?")
  await tap(/Manhattan/)
  await expect(page.locator("#yad-summary")).toHaveText("Two of us. Manhattan.")
})

test("choosing your own place asks for the address", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/yad?train=yours")
  await page.locator(".yad[data-ready]").waitFor()
  const tap = (name: string | RegExp) => page.locator(".s.on.in").getByRole("button", { name }).click()
  await tap("New Jersey")
  await tap(/^Yes/)
  await tap(/A renewal/)
  await expect(page.getByLabel("Street address")).toBeVisible()
})

test("tapping a place on the homepage opens the first question, and Back returns", async ({ page }) => {
  await page.goto("/")
  await page.locator("#training").getByRole("link", { name: /Manhattan/ }).click()
  await page.locator(".yad[data-ready]").waitFor()
  await expect(page.locator("#yad-at")).toHaveText("Training in Manhattan")
  await page.locator(".s.on.in").getByRole("button", { name: "Back" }).click()
  await expect(page.locator("#training")).toBeAttached()
})

for (const width of [390, 768, 900, 1024, 1207, 1440, 1920]) {
  test(`the path reaches the license at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const section = await reach(page)
    await expect(section).toHaveAttribute("data-landed", "")
    await page.waitForTimeout(1_200)
    const gap = await section.evaluate((node) => {
      const paths = [...node.querySelectorAll<SVGPathElement>("svg[data-to] > path")]
      const line = paths.filter((path) => path.ownerSVGElement!.getBoundingClientRect().width).at(-1)!
      const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.getScreenCTM()!)
      const seal = node.querySelector("[class*=_seal_]")!.getBoundingClientRect()
      return Math.hypot(end.x - seal.x - seal.width / 2, end.y - seal.y - seal.height / 2) - seal.width / 2
    })
    expect(gap).toBeLessThan(12)
  })
}
