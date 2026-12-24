/**
 * Carry classes: the range, the 18 rings and the prices.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/classes.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const PLACES = [["Manhattan", "fidi"], ["Brooklyn", "midwood"], ["New Jersey", "longbranch"], ["Your place", "yours"]] as const

for (const [width, height] of [[390, 844], [1180, 900]]) {
  test(`every place rides to the front and opens the form on itself at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/instructors")
    const chips = page.getByRole("group", { name: "Where do you want to train?" })
    for (const [name, key] of [...PLACES.slice(2), ...PLACES.slice(0, 2)]) {
      await chips.getByRole("button", { name }).click()
      await expect(chips.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true")
      await expect(page.getByRole("link", { name: "Find my class" }).first()).toHaveAttribute("href", `/yad?train=${key}`)
      // Its target has arrived, is the only one lit, and is in the middle.
      await expect(page.locator("[data-hit]")).toHaveCount(1, { timeout: 6_000 })
      await expect(page.locator("[data-hit]")).toContainText(name)
      // It is still swinging when it gets there, so wait for it to hang straight.
      const middle = () => page.locator("[data-hit]").evaluate((node) => Math.abs(node.getBoundingClientRect().x + node.getBoundingClientRect().width / 2 - innerWidth / 2))
      await expect.poll(middle, { timeout: 6_000 }).toBeLessThan(12)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await expect(page.locator(".site-header")).toHaveAttribute("data-tone", "light")
    expect(problems).toEqual([])
  })

  test(`the rings count to 18 and the prices follow the group at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/instructors")
    const total = page.locator("[data-total]")
    await expect(total).toHaveText("0")
    await page.locator("[data-lesson]").last().evaluate((step) => scrollBy({ top: step.getBoundingClientRect().top - innerHeight * 0.3, behavior: "instant" }))
    await expect(total).toHaveText("18", { timeout: 5_000 })
    await expect(page.locator("[data-ring][data-on]")).toHaveCount(18)
    const rows = page.locator("[class*=prices] li")
    await expect(rows.first()).toContainText("$599")
    await page.getByRole("button", { name: "Three or four" }).click()
    await expect(rows.first()).toContainText("$449")
    await expect(rows.first()).toContainText("each")
  })
}

test("dragging the rail changes the place", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 900 })
  await page.goto("/instructors")
  await expect(page.locator("[data-hit]")).toContainText("Manhattan", { timeout: 6_000 })
  await page.mouse.move(700, 560)
  await page.mouse.down()
  await page.mouse.move(420, 560, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator("[data-hit]")).toContainText("Brooklyn", { timeout: 6_000 })
  await expect(page.getByRole("link", { name: "Find my class" }).first()).toHaveAttribute("href", "/yad?train=midwood")
})

test("holds still and reads well with less motion, and never links to YAD's own site", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/instructors")
  await expect(page.locator("[data-total]")).toHaveText("18")
  await page.getByRole("button", { name: "Your place" }).click()
  await expect(page.getByRole("heading", { name: "Train at your place" })).toBeVisible()
  expect(await page.locator('main a[href*="yadtactical"]').count()).toBe(0)
  for (const fold of await page.locator("main details summary").all()) await fold.click()
  const { violations } = await new AxeBuilder({ page }).include("main").analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
})
