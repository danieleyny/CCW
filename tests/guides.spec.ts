/**
 * The guides with an object of their own.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/guides.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const GUIDES = [
  { path: "/cost", object: "cost", title: "How much does a NYC gun license cost?", answer: /^\$[\d,]+ to \$[\d,]+$/ },
  { path: "/timeline", object: "timeline", title: "How long does a NYC gun license take?", answer: "About six months" },
  { path: "/requirements", object: "requirements", title: "NYC gun license requirements", answer: "Four things" },
  { path: "/disqualifiers", object: "disqualifiers", title: "What disqualifies you from a NYC gun license", answer: "Set by state law" },
  { path: "/premises-vs-carry", object: "premises", title: "Premises vs carry: which NYC license is which", answer: "One stays, one goes with you" },
  { path: "/gun-license", object: "boroughs", title: "NYC gun license, by borough", answer: "One set of rules" },
  { path: "/gun-license/manhattan", object: "manhattan", title: "Gun license in Manhattan", answer: "Same rules, smaller rooms" },
  { path: "/gun-license/brooklyn", object: "brooklyn", title: "Gun license in Brooklyn", answer: "Everyone at home signs" },
  { path: "/gun-license/queens", object: "queens", title: "Gun license in Queens", answer: "Find 18 hours" },
  { path: "/gun-license/bronx", object: "bronx", title: "Gun license in The Bronx", answer: "Four people vouch for you" },
  { path: "/gun-license/staten-island", object: "staten", title: "Gun license in Staten Island", answer: "Most of it happens at home" },
  { path: "/fees", object: "fees", title: "Current NYC gun license fees", answer: "Two government fees" },
  { path: "/renewal", object: "renewal", title: "NYC gun license renewal", answer: "Every three years" },
  { path: "/reciprocity", object: "reciprocity", title: "Does my permit from another state count?", answer: "Not in New York" },
  { path: "/retired-leo", object: "retired", title: "Carrying as a retired officer", answer: "Two separate paths" },
  { path: "/non-resident-business", object: "business", title: "Gun licenses if you don’t live in the city", answer: "There’s a path for you" },
  { path: "/denied-appeal", object: "denied", title: "If your gun license is denied", answer: "Call an attorney first" },
]
const main = (page: Page) => page.locator("main")
const object = (page: Page, state?: string) => page.locator(`[data-object]${state ? `[data-state="${state}"]` : ""}`)

for (const guide of GUIDES) {
  test(`${guide.path} opens with its object and the answer`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    for (const [width, height] of [
      [390, 844],
      [390, 664],
      [820, 1180],
      [1180, 820],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await page.goto(guide.path)
      await expect(main(page).getByRole("heading", { level: 1, name: guide.title })).toBeInViewport({ ratio: 1 })
      await expect(main(page).locator("header p").filter({ hasText: guide.answer }).first()).toBeInViewport()
      await expect(page.locator(`[data-object="${guide.object}"]`)).toBeInViewport({ ratio: 0.5 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width} wide`).toBeLessThanOrEqual(0)
    }
    await expect(object(page, "end")).toBeAttached()
    expect(problems).toEqual([])
  })

  test(`${guide.path} is readable by everyone and holds still when asked`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(guide.path)
    await expect(object(page, "end")).toBeAttached()
    for (const summary of await main(page).locator("article summary").all()) await summary.click()
    expect((await new AxeBuilder({ page }).include("article").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([])
    expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running" && (animation.effect as KeyframeEffect).target?.closest("article")).length)).toBe(0)
  })
}

test("people can see each object move, not just its first and last picture", async ({ page }) => {
  await page.addInitScript(() => {
    const shown = new Set<number>()
    Object.assign(window, { shown })
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      Reflect.apply(draw, this, args)
      const { canvas } = this
      requestAnimationFrame(() => {
        if (canvas.closest("[data-object]") && getComputedStyle(canvas).opacity === "1") shown.add(Number(args[1]) * 10_000 + Number(args[2]))
      })
    }
  })
  for (const { path } of GUIDES) {
    await page.goto(path)
    await expect(object(page, "end")).toBeAttached()
    expect(await page.evaluate(() => (window as unknown as { shown: Set<number> }).shown.size), path).toBeGreaterThan(12)
  }
})

test("every link at the top leads to its part of the guide", async ({ page }) => {
  for (const { path } of GUIDES) {
    await page.goto(path)
    const links = await main(page).getByRole("navigation", { name: "On this page" }).getByRole("link").evaluateAll((all) => all.map((link) => link.getAttribute("href")!))
    expect(links.length).toBeGreaterThan(2)
    for (const link of links) await expect(page.locator(link)).toHaveCount(1)
  }
})

test("the borough guide leads to all five boroughs, and each leads back", async ({ page }) => {
  await page.goto("/gun-license")
  const cards = page.locator("#article-boroughs").getByRole("link")
  await expect(cards).toHaveText(["Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island"])
  for (const name of ["Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island"]) {
    await page.goto("/gun-license")
    await cards.filter({ hasText: name }).click()
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(`Gun license in ${name}`)
    await expect(main(page).getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Gun license by borough" })).toHaveAttribute("href", "/gun-license")
  }
})

test("the register shows the real fees", async ({ page }) => {
  await page.goto("/cost")
  const fees = await main(page).locator("header dt").allTextContents()
  await expect(page.locator('[data-object="cost"] text')).toHaveText(fees.slice(0, 2))
})

test("people can add up their own total", async ({ page }) => {
  await page.goto("/cost")
  const total = main(page).getByRole("status")
  const start = await total.textContent()
  await main(page).getByRole("button", { name: "Yes, already done" }).click()
  await expect(total).not.toHaveText(start!)
  await expect(main(page).getByText("18-hour firearms course")).toHaveCount(0)
  await main(page).getByRole("button", { name: "I’ll do it myself" }).click()
  await expect(main(page).getByText("Our fee, the only part paid to us")).toHaveCount(0)
  await expect(main(page).getByText("Paid to the NYPD, not refundable")).toBeVisible()
})

test("the front door opens for carry and shuts for premises", async ({ page }) => {
  await page.goto("/premises-vs-carry")
  const pick = (name: string) => main(page).getByRole("button", { name: new RegExp(`^${name}`) })
  await expect(pick("Carry")).toHaveAttribute("aria-pressed", "true")
  await expect(object(page, "end")).toBeAttached()
  // It swings both ways, rather than jumping shut.
  await page.evaluate(() => {
    const door = document.querySelector<HTMLElement>("[data-object]")!
    const seen: string[] = []
    new MutationObserver(() => seen.push(door.dataset.state!)).observe(door, { attributes: true, attributeFilter: ["data-state"] })
    Object.assign(window, { seen })
  })
  await pick("Premises").click()
  await expect(object(page, "start")).toBeAttached()
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["moving", "start"])
  await expect(pick("Premises")).toHaveAttribute("aria-pressed", "true")
  await pick("Carry").click()
  await expect(object(page, "end")).toBeAttached()
})

test("the fees page never prints the notes staff keep on a fee", async ({ page }) => {
  await page.goto("/fees")
  await expect(main(page)).not.toContainText(/likelier current|verify\)|P\.L\. §400|nyc\.gov shows/)
})
