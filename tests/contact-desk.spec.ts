/**
 * Book a call and write to us: the telephone and the typewriter.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/contact-desk.spec.ts
 * With FAKE_SUPABASE=1 and tests/helpers/fake-supabase.mjs running, it also books and writes.
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a local server")
const saves = Boolean(process.env.FAKE_SUPABASE)
const TABLES = "http://127.0.0.1:54321/__tables"

const main = (page: Page) => page.locator("main")
const button = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name, exact: typeof name === "string" })
const picture = (page: Page, name: "phone" | "typewriter") => page.locator(`[data-stage="${name}"][data-on][data-ready]`)
const days = ["2030-01-07", "2030-01-08", "2030-01-09", "2030-01-10", "2030-01-11", "2030-01-14"].map((day) => ({ day, times: ["10:00", "10:30", "11:00", "13:00", "14:30", "16:00", "17:30"] }))
const offer = (page: Page, body: object = { days }, status = 200) => page.route("**/api/public/call-times", (route) => route.fulfill({ status, json: body }))

for (const [width, height] of [
  [390, 844],
  [390, 664],
  [820, 1180],
  [1180, 820],
  [1440, 900],
]) {
  test(`both ways to reach us fit at ${width} by ${height}`, async ({ page }) => {
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await offer(page)
    await page.setViewportSize({ width, height })
    await page.goto("/book")
    await expect(picture(page, "phone")).toBeVisible()
    await button(page, "2:30 PM").click()
    await expect(button(page, "Book Monday at 2:30 PM")).toBeInViewport({ ratio: 0.95 })
    await expect(page.locator("[data-dial-label]")).toHaveText("2:30")
    await button(page, "Write to us").click()
    await expect(picture(page, "typewriter")).toBeVisible()
    await expect(page.locator('[data-stage="phone"][data-on]')).toHaveCount(0)
    if (height > 700) await expect(button(page, "Send message")).toBeInViewport({ ratio: 0.95 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test("what people write is typed on the paper, but never their email or phone", async ({ page }) => {
  await offer(page)
  await page.goto("/contact")
  await expect(main(page).getByRole("heading", { name: "Type it out." })).toBeVisible()
  const paper = page.locator("[data-paper]")
  await expect(picture(page, "typewriter")).toBeVisible()
  await main(page).getByLabel("Name").fill("Dana Rivera")
  await main(page).getByLabel("Phone").pressSequentially("2125550100")
  await main(page).getByLabel("Email").pressSequentially("dana@example.com")
  await main(page).getByLabel("What’s on your mind?").pressSequentially("I live in Brooklyn and want to carry. Where do I start?")
  await expect(paper).toContainText("From Dana Rivera")
  await expect(paper).toContainText("I live in Brooklyn and")
  await expect(paper).toContainText("want to carry. Where do I")
  await expect(paper).not.toContainText("2125550100")
  await expect(paper).not.toContainText("example.com")
})

test("people can change the time, and their details are kept", async ({ page }) => {
  await offer(page)
  await page.goto("/book")
  await expect(button(page, "Choose a time")).toBeDisabled()
  await button(page, "Tuesday, January 8").click()
  await button(page, "11:00 AM").click()
  await button(page, "Book Tuesday at 11:00 AM").click()
  await expect(main(page).getByRole("heading", { name: "Who do we call?" })).toBeFocused()
  await main(page).getByLabel("Name").first().fill("Dana Rivera")
  await button(page, "Change").click()
  await button(page, "4:00 PM").click()
  await button(page, "Book Tuesday at 4:00 PM").click()
  await expect(main(page).getByLabel("Name").first()).toHaveValue("Dana Rivera")
  await expect(main(page).getByText("Tuesday, Jan 8 at 4:00 PM")).toBeVisible()
})

test("when the calendar can't be reached, people still get our number", async ({ page }) => {
  await offer(page, { days: [] }, 503)
  await page.goto("/book")
  await expect(main(page).getByText("We can’t show our open times right now.")).toBeVisible()
  await expect(main(page).getByRole("link", { name: "(929) 352-5961" }).first()).toHaveAttribute("href", "tel:9293525961")
})

test("the open times are weekdays from 10 to 6", async ({ request }) => {
  test.skip(!saves && !process.env.PLAYWRIGHT_BASE_URL?.startsWith("https"), "needs a database")
  const { days } = await (await request.get("/api/public/call-times")).json()
  expect(days.length).toBeGreaterThan(5)
  for (const { day, times } of days) {
    expect([1, 2, 3, 4, 5]).toContain(new Date(`${day}T12:00Z`).getUTCDay())
    for (const time of times) expect(time >= "10:00" && time <= "17:30").toBe(true)
  }
})

const book = async (page: Page, email: string) => {
  await main(page).getByLabel("Name").first().fill("Dana Rivera")
  await main(page).getByLabel("Phone").first().fill("212 555 0100")
  await main(page).getByLabel("Email").first().fill(email)
  await button(page, "Book my call").click()
}

test("a booked call is saved, the phone is picked up, and nobody else can have that time", async ({ page, request }) => {
  test.skip(!saves, "needs the stand-in database")
  await page.goto("/book")
  const time = main(page).getByRole("group", { name: "Time" }).getByRole("button").nth(3)
  const picked = (await time.textContent())!
  await time.click()
  await button(page, /^Book \w+ at /).click()
  await book(page, `call-${Date.now()}@example.com`)
  await expect(main(page).getByRole("heading", { name: "We’ll call you." })).toBeFocused()
  await expect(main(page).getByText("We’ll call 212 555 0100.")).toBeVisible()
  await expect(main(page).getByText(picked)).toBeVisible()
  await expect(page.locator('[data-hand="up"]')).toBeAttached()
  const download = page.waitForEvent("download")
  await button(page, "Add it to my calendar").click()
  expect((await download).suggestedFilename()).toBe("gun-license-nyc-call.ics")

  const { appointments } = await (await request.get(TABLES)).json()
  expect(appointments.at(-1)).toMatchObject({ type: "consult", location: "Phone" })

  await page.goto("/book")
  await expect(main(page).getByRole("group", { name: "Time" }).getByRole("button").first()).toBeVisible()
  await expect(button(page, picked)).toHaveCount(0)
})

test("a time that goes while someone is typing sends them back to pick another", async ({ page }) => {
  test.skip(!saves, "needs the stand-in database")
  // Sunday is never open, so our side turns it down.
  let calls = 0
  await page.route("**/api/public/call-times", (route) => (calls++ ? route.continue() : route.fulfill({ json: { days: [{ day: "2030-01-06", times: ["10:00"] }] } })))
  await page.goto("/book")
  await button(page, "10:00 AM").click()
  await button(page, "Book Sunday at 10:00 AM").click()
  await book(page, "late@example.com")
  await expect(main(page).getByRole("alert").first()).toHaveText("That time was just taken. Please pick another.")
  await expect(button(page, "Choose a time")).toBeDisabled()
  await expect(button(page, "10:30 AM")).toBeVisible()
})

test("a message is saved and the letter goes out", async ({ page, request }) => {
  test.skip(!saves, "needs the stand-in database")
  const email = `letter-${Date.now()}@example.com`
  await page.goto("/contact")
  await main(page).getByLabel("Name").fill("Dana Rivera")
  await main(page).getByLabel("Email").fill(email)
  await main(page).getByLabel("What’s on your mind?").fill("Where do I start?")
  await button(page, "Send message").click()
  await expect(main(page).getByRole("heading", { name: "It’s on its way." })).toBeFocused()
  await expect(main(page).getByText(`Thank you, Dana. We’ll reply to ${email}`)).toBeVisible()
  const { clients } = await (await request.get(TABLES)).json()
  expect(clients.some((client: { email: string }) => client.email === email)).toBe(true)
})

test("both ways are readable by everyone, and hold still when asked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await offer(page)
  await page.goto("/book")
  await expect(picture(page, "phone")).toBeVisible()
  await button(page, "2:30 PM").click()
  const scan = async () => expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([])
  await scan()
  await button(page, "Book Monday at 2:30 PM").click()
  await scan()
  await button(page, "Write to us").click()
  await expect(picture(page, "typewriter")).toBeVisible()
  await scan()
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect as KeyframeEffect).target?.closest("main")).length)).toBe(0)
})
