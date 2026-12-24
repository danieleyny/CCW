/**
 * The YAD class finder, start to finish, in a real browser.
 *
 * Run against a local build with any database: the request route is answered
 * here, so nothing is stored.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/yad-flow.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: "reduce" } })
test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")

const heading = (page: Page) => page.locator(".s.on.in :is(h1, h2)")
const tap = (page: Page, name: string | RegExp) => page.locator(".s.on.in").getByRole("button", { name }).click()

async function open(page: Page) {
  const problems: string[] = []
  page.on("pageerror", (error) => problems.push(error.message))
  await page.goto("/yad")
  await page.locator(".yad[data-ready]").waitFor()
  return problems
}
async function stub(page: Page, status = 200) {
  const sent: Record<string, unknown>[] = []
  await page.route("**/yad/request", (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status, json: status === 200 ? { ok: true } : { error: "Please wait a few minutes before trying again." } })
  })
  return sent
}
async function details(page: Page) {
  await page.getByLabel("Name").fill("Alex Morgan")
  await page.getByLabel("Email").fill("alex@example.test")
  await page.getByLabel("Mobile").fill("(212) 555-0148")
  await page.getByText("Share this with YAD").click()
}

test("a class at home, with Back keeping every answer", async ({ page }) => {
  const problems = await open(page)
  const sent = await stub(page)
  await tap(page, "Find my class")
  await tap(page, "New York City")
  await expect(heading(page)).toHaveText("Do you live in New York City?")
  await tap(page, "No, outside the city")
  await tap(page, /A carry class/)
  await tap(page, /Two of us/)
  await tap(page, /My home or office/)
  await tap(page, "Use this address")
  await expect(page.getByRole("alert").filter({ hasText: "street address" })).toBeVisible()
  await page.getByLabel("Street address").fill("120 Broadway")
  await page.getByLabel("ZIP code").fill("10271")
  await page.getByLabel("City").fill("New York")
  await tap(page, "Use this address")
  await expect(heading(page)).toHaveText("NYC carry class")
  await expect(page.locator("#yad-price")).toHaveText("$499each")
  await expect(page.locator("#yad-summary")).toHaveText("Two of us. 120 Broadway.")

  // The browser's Back button walks the same path, one screen at a time.
  await page.goBack()
  await expect(page.getByLabel("Street address")).toHaveValue("120 Broadway")
  await page.goBack()
  await expect(page.locator(".s.on .cur")).toContainText("My home or office")
  await page.goBack()
  await expect(page.locator(".s.on .cur")).toContainText("Two of us")

  // Change the group and the location. The old price and address must go.
  await tap(page, /Five or more/)
  await tap(page, /Brooklyn/)
  await expect(page.locator("#yad-price")).toHaveText("YAD will quote you")
  await expect(page.locator("#yad-summary")).toHaveText("Five or more. Brooklyn.")

  await tap(page, "Send my request")
  await expect(page.locator("#yad-details-error")).toHaveText("Add your name.")
  await expect(page.getByLabel("Share this with YAD")).not.toBeChecked()
  await details(page)
  await tap(page, "Send my request")
  await expect(heading(page)).toHaveText("You’re all set, Alex.")
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ place: "nyc", lives: "out", need: "first", group: "5+", location: "midwood", address: null, consent: true })
  expect(JSON.stringify(sent[0])).not.toMatch(/price|class/)
  await expect(page.locator(".s.on").getByRole("link", { name: "Done" })).toHaveAttribute("href", "/")
  expect(problems).toEqual([])
})

test("a renewal and a call skip the group", async ({ page }) => {
  await open(page)
  const sent = await stub(page)
  await tap(page, "Find my class")
  await tap(page, "Both")
  await tap(page, "Somewhere else")
  await tap(page, /Renewals/)
  await expect(heading(page)).toHaveText("Where should we train you?")
  await tap(page, /New Jersey/)
  await expect(heading(page)).toHaveText("NYC and NJ renewal")
  await expect(page.locator("#yad-price")).toHaveText("$249each")
  await page.goBack()
  await page.goBack()
  await tap(page, /Not sure/)
  await tap(page, /Manhattan/)
  await expect(heading(page)).toHaveText("We’ll help you choose")
  await expect(page.locator("#yad-price")).toHaveText("")
  await details(page)
  await tap(page, "Send my request")
  await expect(heading(page)).toHaveText(/all set/)
  expect(sent[0]).toMatchObject({ need: "unsure", group: null })
})

test("a failed save keeps the form", async ({ page }) => {
  await open(page)
  await stub(page, 429)
  for (const name of ["Find my class", "New Jersey", "Yes, in New Jersey"]) await tap(page, name)
  await tap(page, /A renewal/)
  await tap(page, /Manhattan/)
  await details(page)
  await tap(page, "Send my request")
  await expect(page.locator("#yad-details-error")).toContainText("Please wait a few minutes")
  await expect(page.locator("#yad-details-error a")).toHaveAttribute("href", /^tel:\d{10}$/)
  await expect(page.getByLabel("Email")).toHaveValue("alex@example.test")
  await expect(page.locator(".s.on").getByRole("button", { name: "Send my request" })).toBeEnabled()
})

test("About YAD opens anywhere and returns to the same screen", async ({ page }) => {
  await open(page)
  await tap(page, "Find my class")
  await tap(page, "New York City")
  await page.locator("header").getByRole("button", { name: "About YAD" }).click()
  await expect(heading(page)).toHaveText("YAD Tactical Academy")
  await tap(page, "Included")
  await expect(heading(page)).toHaveText("It’s all in the price")
  await tap(page, "Where")
  await expect(heading(page)).toHaveText("Train where it suits you")
  await page.getByText("About Gun License NYC").click()
  await expect(page.getByText("not affiliated with or endorsed by")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(heading(page)).toHaveText("Do you live in New York City?")
  await expect(heading(page)).toBeFocused()
})

test("nothing is cut off, every screen passes the accessibility scan, and no one is named", async ({ page }) => {
  test.setTimeout(180_000)
  await open(page)
  await stub(page)
  const check = async () => {
    for (const [width, height] of [[360, 640], [390, 844], [820, 1180], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(120)
      const box = await page.locator(".s.on .pn").evaluate((panel) => {
        const area = panel.getBoundingClientRect()
        const screen = panel.closest(".s")!
        return { top: area.top, bottom: area.bottom - innerHeight, sideways: screen.scrollWidth - innerWidth }
      })
      expect(box.top, `${width}x${height} top`).toBeGreaterThan(40)
      expect(box.bottom, `${width}x${height} bottom`).toBeLessThanOrEqual(0)
      expect(box.sideways, `${width}x${height} sideways`).toBeLessThanOrEqual(0)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    const { violations } = await new AxeBuilder({ page }).include(".yad").analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual([])
  }
  await tap(page, "About YAD Tactical Academy")
  for (const tab of ["Included", "Where"]) {
    await check()
    await tap(page, tab)
  }
  await check()
  await tap(page, "Back")
  await tap(page, "Find my class")
  for (const name of [/New York City/, /Yes/, /A carry class/, /Just me/, /My home/]) {
    await check()
    await tap(page, name)
  }
  await check()
  await page.getByLabel("Street address").fill("120 Broadway")
  await page.getByLabel("ZIP code").fill("10271")
  await page.getByLabel("City").fill("New York")
  await tap(page, "Use this address")
  await check()
  await details(page)
  await tap(page, "Send my request")
  await expect(heading(page)).toHaveText(/all set/)
  await check()
  // YAD asked us to feature the academy, not its people.
  expect(await page.content()).not.toMatch(/bruce|stein/i)
})

test("works by keyboard alone", async ({ page }) => {
  await open(page)
  const press = async (name: string | RegExp) => {
    const button = page.locator(".s.on.in").getByRole("button", { name })
    await button.focus()
    await page.keyboard.press("Enter")
  }
  await press("Find my class")
  await expect(heading(page)).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(page.locator(":focus")).toContainText("New York City")
  await press("New Jersey")
  await expect(heading(page)).toHaveText("Do you live in New Jersey?")
})

test("without WebGL each question still has its picture", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === "webgl2" ? null : (get as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof get
  })
  await open(page)
  const art = page.locator("[data-still] > div")
  await expect(art).toHaveAttribute("data-name", "start")
  await tap(page, "Find my class")
  await tap(page, "New Jersey")
  await expect(heading(page)).toHaveText("Do you live in New Jersey?")
  await expect(art).toHaveAttribute("data-name", "home_nj")
})

test("the page is public and can be found, and only our own page can send a request", async ({ page, request }) => {
  await open(page)
  await expect(page.locator("#pin")).toHaveCount(0)
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/yad$/)
  expect((await request.post("/yad/request", { data: {}, headers: { origin: "https://elsewhere.example" } })).status()).toBe(403)
})

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`quick taps inside About YAD all count (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    const problems = await open(page)
    await tap(page, "About YAD Tactical Academy")
    for (const [tab, title] of [
      ["Included", "It’s all in the price"],
      ["Where", "Train where it suits you"],
      ["The academy", "YAD Tactical Academy"],
    ]) {
      await tap(page, tab)
      await expect(heading(page)).toHaveText(title)
    }
    await tap(page, "Back")
    await expect(heading(page)).toHaveText("Your carry class, sorted.")
    expect(problems).toEqual([])
  })
}
