/**
 * How people found us, from the visit to the record.
 *   PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/lead-source.spec.ts
 * With FAKE_SUPABASE=1 and tests/helpers/fake-supabase.mjs running, it also checks what is saved.
 */
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.PLAYWRIGHT_BASE_URL, "needs a server")
const saves = Boolean(process.env.FAKE_SUPABASE)
const TABLES = "http://127.0.0.1:54321/__tables"
const GOOGLE = "https://www.google.com/"

async function remembered(page: Page) {
  const cookie = (await page.context().cookies()).find(({ name }) => name === "gln_found")
  return cookie && { ...cookie, value: JSON.parse(decodeURIComponent(cookie.value)) }
}

test("the first visit is remembered through the rest of the site, for 90 days", async ({ page }) => {
  await page.goto("/cost?utm_campaign=ignored&email=a@b.com", { referer: GOOGLE })
  await page.goto("/pricing", { referer: page.url() })
  await page.goto("/faq?utm_source=instagram&utm_campaign=reel")
  const cookie = (await remembered(page))!
  expect(cookie.value.first).toMatchObject({ through: "Google search", page: "/cost" })
  expect(cookie.value.last).toMatchObject({ through: "Instagram", campaign: "reel", page: "/faq" })
  expect(cookie.httpOnly).toBe(true)
  expect(cookie.expires - Date.now() / 1000).toBeGreaterThan(89 * 86400)
  expect(JSON.stringify(cookie.value)).not.toContain("a@b.com")
})

test("someone's private link is never counted as a visit", async ({ page }) => {
  await page.goto("/r/some-private-token", { referer: "https://mail.google.com/" })
  expect(await remembered(page)).toBeUndefined()
})

test.describe("what is saved", () => {
  test.skip(!saves, "needs the stand-in database")
  test.beforeEach(async ({ request }) => void (await request.put(TABLES, { data: {} })))
  const tables = async (page: Page) => (await page.request.get(TABLES)).json()

  test("a message carries how they found us, once", async ({ page }) => {
    await page.goto("/cost", { referer: GOOGLE })
    for (const again of [false, true]) {
      await page.goto("/contact")
      const main = page.locator("main")
      await main.getByLabel("Name").fill("Dana Rivera")
      await main.getByLabel("Email").fill("dana@example.com")
      await main.getByLabel("What’s on your mind?").fill("Where do I start?")
      await main.getByRole("button", { name: "Send message" }).click()
      await expect.poll(async () => ((await tables(page)).activity_log ?? []).filter((row: { action: string }) => row.action === "lead.source").length).toBe(again ? 2 : 1)
    }
    const { activity_log, clients, cases } = await tables(page)
    const rows = activity_log.filter((row: { action: string }) => row.action === "lead.source")
    expect(rows[0]).toMatchObject({ client_id: clients[0].id, case_id: cases[0].id, detail: { through: "Google search", page: "/cost", via: "contact", returning: false } })
    expect(rows[1].detail.returning).toBe(true)
  })

  test("so does the emailed checklist", async ({ page }) => {
    await page.goto("/checklist?utm_source=tiktok")
    const reply = await page.request.post("/api/subscribe", { data: { email: "dana@example.com", offer: "checklist", from: "test", payload: { track: "resident", adults: false, have: [] } } })
    expect(reply.ok()).toBe(true)
    const { subscribers } = await tables(page)
    expect(subscribers[0].payload).toMatchObject({ track: "resident", found: { through: "TikTok", page: "/checklist" } })
  })

  test("and a new account", async ({ page }) => {
    await page.goto("/gun-license/bronx", { referer: "https://www.reddit.com/" })
    await page.goto("/auth/sign-up")
    await page.getByLabel("Full name").fill("Dana Rivera")
    await page.getByLabel("Email").fill("dana@example.com")
    await page.locator("#password").fill("not-a-real-one-1")
    await page.locator("main").getByRole("button", { name: "Create my account" }).click()
    await expect.poll(async () => (await tables(page)).activity_log?.find((row: { action: string }) => row.action === "lead.source")?.detail).toMatchObject({ through: "Reddit", page: "/gun-license/bronx", via: "self_signup" })
  })

  test("and staff can see which channels bring paying clients", async ({ page, request }) => {
    const at = new Date(Date.now() - 36e5).toISOString()
    const kase = (id: string) => ({ id, client_id: id, stage: "lead", status: "active", service_mode: null, brand: "gln", brand_origin: "gln", created_at: at, updated_at: at, is_demo: false, license_issued_on: null, license_expires_on: null })
    await request.put(TABLES, {
      data: {
        profiles: [{ id: "user-1", role: "admin", full_name: "Test Owner", email: "test@example.test" }],
        clients: ["one", "two"].map((id) => ({ id, full_name: `Test ${id}`, email: `${id}@example.com`, track: "resident", lead_source: "contact" })),
        cases: [kase("one"), kase("two")],
        activity_log: [{ id: "a", case_id: "one", action: "lead.source", created_at: at, detail: { through: "Google search", page: "/cost", returning: false } }],
        payments: [{ id: "p", case_id: "one", amount_cents: 149900, status: "paid", paid_at: at, created_at: at, updated_at: at, brand: "gln" }],
      },
    })
    await page.goto("/auth/login?redirect=/admin/reports")
    await page.getByLabel("Email").fill("test@example.test")
    await page.locator("#password").fill("not-a-real-one-1")
    await page.locator("main").getByRole("button", { name: "Sign in", exact: true }).click()
    await page.waitForURL((url) => !url.pathname.startsWith("/auth"))
    await page.goto("/admin/reports")
    const rows = page.getByRole("region", { name: "How people found us" }).getByRole("row")
    await expect(rows).toHaveText([/Leads/, /Google search\s*1\s*1\s*\$1,499/, /Not recorded\s*1\s*0\s*\$0/])
  })
})
