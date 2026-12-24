/**
 * Pay first: an unpaid applicant sees the payment page and nothing else.
 *   node tests/helpers/fake-supabase.mjs
 *   (start the site against it, with STRIPE_ENABLED=true and ACCESS_CODES="LETMEIN:full_concierge:comp:comp")
 *   FAKE_SUPABASE=1 PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/pay-first.spec.ts
 */
import { expect, test, type Page } from "@playwright/test"

test.skip(!process.env.FAKE_SUPABASE, "needs the stand-in database")
test.describe.configure({ mode: "serial" })

const DB = "http://127.0.0.1:54321/__tables"
const PAID = { id: "pay-1", case_id: "case-1", client_id: "client-1", status: "paid", package_key: "full_concierge", description: "Full Concierge", amount_cents: 100000, type: "full", brand: "gln", created_at: "2026-12-24T00:00:00Z" }

async function start(page: Page, kase: object = {}, more: object = {}) {
  await fetch(DB, {
    method: "PUT",
    body: JSON.stringify({
      profiles: [{ id: "user-1", role: "client", full_name: "Test Tester" }],
      clients: [{ id: "client-1", profile_id: "user-1", full_name: "Test Tester", email: "test@example.test", track: "resident" }],
      cases: [{ id: "case-1", client_id: "client-1", stage: "lead", status: "active", service_mode: null, brand: "gln", brand_origin: "gln", application_type: "concealed_carry", created_at: "2026-12-24T00:00:00Z", ...kase }],
      service_packages: [{ key: "full_concierge", name: "Full Concierge", blurb: "End-to-end help.", price_cents: 100000, price_label: "$1,000", featured: true, refile_promise: true, sold_by: ["gln"], active: true, sort: 1 }],
      ...more,
    }),
  })
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "user-1", exp: 4102444800, role: "authenticated" })}.c2ln`
  const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: "user-1", email: "test@example.test" } }
  await page.context().addCookies([{ name: "sb-127-auth-token", value: `base64-${part(session)}`, url: process.env.PLAYWRIGHT_BASE_URL! }])
}
const menus = (page: Page) => page.locator("nav a[href^='/portal/'], a[href='/portal/profile']")
const here = (page: Page) => new URL(page.url()).pathname

for (const width of [390, 1180]) {
  test(`every way in leads to payment, with no menu, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await start(page)
    for (const path of ["", "/checklist", "/documents", "/people", "/messages", "/profile", "/privacy", "/intake", "/concierge", "/license", "/choose-path", "/filing-pack", "/forms/PRE-01"]) {
      await page.goto(`/portal${path}`)
      expect(`${path} → ${here(page)}`).toBe(`${path} → /portal/enroll`)
    }
    await expect(page.getByRole("button", { name: /Pay \$1,000/ })).toBeVisible()
    await expect(menus(page)).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    // A refresh must not bounce between pages.
    await page.reload()
    expect(here(page)).toBe("/portal/enroll")
  })
}

test("the license choice still comes first, also with no menu", async ({ page }) => {
  await start(page, { application_type: null })
  await page.goto("/portal/documents")
  expect(here(page)).toBe("/portal/license-path")
  await expect(menus(page)).toHaveCount(0)
})

test("paying opens the portal, and an unmarked concierge payment no longer loops", async ({ page }) => {
  await start(page, { stage: "signed_up_paid" }, { payments: [PAID] })
  await page.goto("/portal")
  expect(here(page)).toBe("/portal/concierge")
  expect((await (await fetch(DB)).json()).cases[0].service_mode).toBe("concierge")
  await expect(menus(page).first()).toBeAttached()
})

test("a full access code opens the portal straight away, menu included", async ({ page }) => {
  await start(page)
  await page.goto("/portal/enroll")
  await page.getByRole("button", { name: /access code/i }).click()
  await page.getByPlaceholder(/access code/i).fill("letmein")
  await page.getByRole("button", { name: "Apply" }).click()
  await page.waitForURL("**/portal/concierge")
  await expect(menus(page).first()).toBeAttached()
})

test("employer-covered and already-running cases are not shut out", async ({ page }) => {
  await start(page, { service_mode: "concierge" }, { case_sponsorships: [{ id: "s-1", case_id: "case-1", revoked_at: null }] })
  await page.goto("/portal/profile")
  expect(here(page)).toBe("/portal/profile")
  await start(page, { service_mode: "self_guided", stage: "document_collection" })
  await page.goto("/portal/profile")
  expect(here(page)).toBe("/portal/profile")
})
