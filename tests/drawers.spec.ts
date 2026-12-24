/**
 * The drawers at the foot of a page.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/drawers.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const cabinet = (page: import("@playwright/test").Page) => page.locator("section[aria-labelledby$='-title']").filter({ hasText: "Pull a drawer" })

for (const [width, height] of [[390, 844], [1180, 900]]) {
  test(`one drawer is open at a time, with its answer and link, at ${width}px`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/partners")
    const section = cabinet(page)
    await section.scrollIntoViewIfNeeded()
    const drawers = section.getByRole("button")
    await expect(drawers).toHaveCount(4)
    const links = ["/do-i-need-a-lawyer", "/denied-appeal", "/disqualifiers", "/contact"]
    for (const i of [1, 3, 2, 0]) {
      await drawers.nth(i).click()
      await expect(drawers.nth(i)).toHaveAttribute("aria-expanded", "true")
      await expect(section.locator("[aria-expanded=true]")).toHaveCount(1)
      const link = section.locator("li[data-open] a")
      await expect(link).toHaveAttribute("href", links[i])
      // The other cards go back in, and their links go with them.
      await expect(section.getByRole("link")).toHaveCount(1)
      // Once it has stopped moving, the link can really be pressed.
      await link.click({ trial: true })
    }
    // The floating eligibility bar keeps off the drawers.
    await expect(page.locator("[class*=EligibilityNudge][data-visible=true]")).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test("every answer is in the page before any script runs", async ({ request }) => {
  const html = await (await request.get("/requirements")).text()
  for (const href of ["/checklist", "/instructors", "/cost", "/glossary"]) expect(html).toContain(`href="${href}"`)
  expect(html).toContain("The short answer")
  expect(html).not.toContain("Related ·")
})

test("reads well with less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/faq")
  const section = cabinet(page)
  await section.scrollIntoViewIfNeeded()
  await section.getByRole("button").nth(2).click()
  await expect(section.getByRole("link", { name: "See the timeline" })).toBeVisible()
  const id = await section.getAttribute("aria-labelledby")
  const { violations } = await new AxeBuilder({ page }).include(`section[aria-labelledby="${id}"]`).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
})
