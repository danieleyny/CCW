/**
 * The free checklist: a case that fills as people check things off.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/checklist-case.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const main = (page: Page) => page.locator("main")
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true })
const inCase = (page: Page) => page.locator("[data-slot][data-in]")
const boxes = (page: Page) => main(page).getByRole("checkbox")
/** An item in the list. Its name also appears under "The rules behind this list". */
const item = (page: Page, name: string) => page.getByTestId("checklist-item").getByText(name)

for (const [width, height] of [
  [390, 844],
  [390, 664],
  [820, 1180],
  [1180, 820],
  [1440, 900],
  [1920, 1080],
]) {
  test(`the case and the list fit at ${width} by ${height}`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto("/checklist")
    await expect(main(page).getByRole("heading", { name: "Pack your case." })).toBeInViewport()
    if (height > 700) await expect(button(page, "Start packing")).toBeInViewport({ ratio: 0.95 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

    // While they work down the list, the slots stay in sight and nothing is covered.
    const row = item(page, "Rules and law affidavit")
    await button(page, "Start packing").click()
    await page.waitForTimeout(900)
    await row.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }))
    await row.click()
    await expect(page.locator('[data-slot="f3"][data-in]')).toBeInViewport({ ratio: 0.9 })
    await expect(main(page).getByRole("status")).toHaveText("1 of 19 packed")
    await expect(main(page).getByRole("status")).toBeInViewport()
    expect(problems).toEqual([])
  })
}

test("the questions change the list", async ({ page }) => {
  await page.goto("/checklist")
  await expect(page.getByTestId("checklist-count")).toHaveText("19")
  await expect(item(page, "Statement that you live alone")).toBeVisible()
  await button(page, "Yes").click()
  await expect(item(page, "Affidavit from each adult at home")).toBeVisible()
  await expect(item(page, "Statement that you live alone")).toHaveCount(0)
  await button(page, "I live outside NYC").click()
  await expect(page.getByTestId("checklist-count")).toHaveText("21")
  await item(page, "Your county carry license").click()
  await expect(page.locator('[data-slot="county"][data-in]')).toHaveCount(1)
})

test("progress is still there after they come back, and things can be taken out again", async ({ page }) => {
  await page.goto("/checklist")
  await boxes(page).nth(0).check()
  await boxes(page).nth(1).check()
  await button(page, "Yes").click()
  await page.reload()
  await expect(button(page, "Keep packing")).toBeVisible()
  await expect(button(page, "Yes")).toHaveAttribute("aria-pressed", "true")
  await expect(boxes(page).nth(0)).toBeChecked()
  await expect(inCase(page)).toHaveCount(2)
  await boxes(page).nth(0).uncheck()
  await expect(inCase(page)).toHaveCount(1)
})

test("when everything is in, the lid closes, and opens again if something comes out", async ({ page }) => {
  await page.goto("/checklist")
  const total = await boxes(page).count()
  for (let i = 0; i < total; i++) await boxes(page).nth(i).check()
  await expect(page.locator('[data-lid="shut"]')).toBeAttached()
  await expect(main(page).getByRole("status")).toHaveText("Ready to file")
  await expect(main(page).getByRole("heading", { name: "You’re packed." })).toBeVisible()
  await page.reload()
  await expect(page.locator('[data-lid="shut"]')).toBeAttached()
  await boxes(page).nth(3).uncheck()
  await expect(page.locator('[data-lid="open"]')).toBeAttached()
})

test("the list can be emailed, and we say so only when it was", async ({ page }) => {
  let body: { payload?: object } = {}
  let emailed = false
  await page.route("**/api/subscribe", (route) => {
    body = route.request().postDataJSON()
    return route.fulfill({ json: { ok: true, emailed } })
  })
  await page.goto("/checklist")
  await boxes(page).nth(0).check()
  await main(page).getByLabel("Your email").fill("dana@example.com")
  await button(page, "Email me this list").click()
  await expect(main(page).getByRole("alert")).toContainText("We couldn’t send it just now.")
  emailed = true
  await button(page, "Email me this list").click()
  await expect(main(page).getByText("Sent. Check dana@example.com.")).toBeFocused()
  expect(body.payload).toEqual({ track: "resident", adults: false, have: ["IDN-01"] })
})

test("it is readable by everyone, works from the keyboard, and holds still when asked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/checklist")
  await boxes(page).nth(0).focus()
  await page.keyboard.press("Space")
  await expect(inCase(page)).toHaveCount(1)
  for (const summary of await main(page).locator("summary").all()) await summary.click()
  expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running").length)).toBe(0)
})
