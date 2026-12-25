/**
 * The agreements on the signing desk. Set up as for tests/pay-first.spec.ts.
 *   FAKE_SUPABASE=1 PLAYWRIGHT_BASE_URL=http://localhost:3199 pnpm exec playwright test tests/signing-desk.spec.ts
 */
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { AGREEMENTS, AGREEMENTS_CONSENT } from "../config/agreements"

test.skip(!process.env.FAKE_SUPABASE, "needs the stand-in database")
test.describe.configure({ mode: "serial" })

const DB = "http://127.0.0.1:54321/__tables"
const read = async () => (await fetch(DB)).json()

async function start(page: Page, more: object = {}) {
  await fetch(DB, {
    method: "PUT",
    body: JSON.stringify({
      profiles: [{ id: "user-1", role: "client", full_name: "Maya Cole" }],
      clients: [{ id: "client-1", profile_id: "user-1", full_name: "Maya Cole", email: "test@example.test", track: "resident" }],
      cases: [{ id: "case-1", client_id: "client-1", stage: "signed_up_paid", status: "active", service_mode: "concierge", brand: "gln", brand_origin: "gln", application_type: "concealed_carry" }],
      payments: [{ id: "pay-1", case_id: "case-1", status: "paid", package_key: "full_concierge" }],
      ...more,
    }),
  })
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "user-1", exp: 4102444800, role: "authenticated" })}.c2ln`
  const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: "user-1", email: "test@example.test" } }
  await page.context().addCookies([{ name: "sb-127-auth-token", value: `base64-${part(session)}`, url: process.env.PLAYWRIGHT_BASE_URL! }])
  await page.goto("/portal/concierge")
}
const menus = (page: Page) => page.locator("nav a[href^='/portal/'], a[href='/portal/profile']")
const agree = (page: Page) => page.getByRole("button", { name: "I agree" })
const toSignature = async (page: Page) => {
  for (let i = 0; i < AGREEMENTS.length; i++) {
    await expect(page.getByText(`Page ${i + 1} of 6`)).toBeVisible()
    await agree(page).click()
  }
  await expect(page.getByRole("heading", { name: "Your signature" })).toBeVisible()
}

for (const [width, height] of [[390, 664], [820, 1180], [1180, 820]]) {
  test(`every word is shown, then one drawn signature opens the concierge, at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000)
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.setViewportSize({ width, height })
    await start(page)
    await expect(menus(page)).toHaveCount(0)
    for (const { title, summary, body } of AGREEMENTS) {
      const paper = page.getByRole("region", { name: title })
      await expect(paper).toContainText(summary)
      await expect(paper).toContainText(body)
      // The answer is on screen without scrolling the page.
      expect(await agree(page).evaluate((node) => node.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
      await agree(page).click()
    }
    await expect(page.getByText(AGREEMENTS_CONSENT)).toBeAttached()

    // Nothing is saved without a signature.
    const sign = page.getByRole("button", { name: "Sign and go in" })
    await sign.click()
    await expect(page.getByRole("alert").filter({ hasText: "Draw or type" })).toBeVisible()
    expect((await read()).case_agreements ?? []).toHaveLength(0)

    await page.waitForTimeout(900)
    const line = (await page.locator("canvas").boundingBox())!
    await page.mouse.move(line.x + 40, line.y + line.height * 0.6)
    await page.mouse.down()
    for (let i = 1; i <= 24; i++) await page.mouse.move(line.x + 40 + i * 7, line.y + line.height * (0.5 + 0.25 * Math.sin(i)))
    await page.mouse.up()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await sign.click()
    await expect(page.getByRole("heading", { name: "Welcome, Maya." })).toBeVisible({ timeout: 15_000 })
    // The menu comes back without a reload.
    await expect(menus(page).first()).toBeAttached()

    const saved = await read()
    expect(saved.case_agreements.map((row: { kind: string; version: number }) => [row.kind, row.version])).toEqual(AGREEMENTS.map((a) => [a.kind, a.version]))
    expect(saved.case_agreements[0].signer_name).toBe("Maya Cole")
    expect(saved.signatures).toHaveLength(1)
    expect(saved.signatures[0].consent_text).toBe(AGREEMENTS_CONSENT)
    expect(problems).toEqual([])
  })
}

test("a typed signature works from the keyboard, and Back un-agrees a page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await start(page)
  await agree(page).click()
  await agree(page).click()
  await page.getByRole("button", { name: "Back", exact: true }).click()
  await expect(page.getByText("Page 2 of 6")).toBeVisible()
  await expect(page.getByRole("heading", { name: "One agreed, five to go." })).toBeVisible()
  for (let i = 0; i < 5; i++) await agree(page).press("Enter")
  await page.getByRole("button", { name: "Type it" }).press("Enter")
  await expect(page.getByRole("img", { name: "Your signature" })).toBeVisible()
  await page.getByLabel("Your full legal name").fill("")
  await page.getByRole("button", { name: "Sign and go in" }).press("Enter")
  await expect(page.getByRole("alert").filter({ hasText: "full legal name" })).toBeVisible()
  await page.getByLabel("Your full legal name").fill("Maya R. Cole")
  await page.waitForTimeout(400)
  await page.getByRole("button", { name: "Sign and go in" }).press("Enter")
  await expect(page.getByRole("heading", { name: "Welcome, Maya." })).toBeVisible({ timeout: 15_000 })
  expect((await read()).case_agreements[0].signer_name).toBe("Maya R. Cole")
})

test("disagreeing reaches our team and signs nothing", async ({ page }) => {
  await start(page)
  await page.getByRole("button", { name: "I don’t agree" }).click()
  const ask = page.getByRole("dialog")
  await expect(ask).toContainText("Let’s talk about it.")
  await expect(page.getByText(/self-guided/i)).toHaveCount(0)
  await ask.getByRole("textbox").fill("What does limited scope mean?")
  await ask.getByRole("button", { name: "Send to our team" }).click()
  await expect(ask).toContainText("We’ve got your message.")
  const saved = await read()
  expect(saved.messages[0].body).toBe("About the agreement “Limited-scope preparation engagement”: What does limited scope mean?")
  expect(saved.case_agreements ?? []).toHaveLength(0)
  await ask.getByRole("link", { name: "your messages" }).click()
  await page.waitForURL("**/portal/messages")
  await page.getByRole("link", { name: "Agreements" }).click()
  await expect(page.getByText("Page 1 of 6")).toBeVisible()
})

test("someone asked to sign again, because the wording changed, keeps their menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 783 })
  await start(page, { case_agreements: [{ case_id: "case-1", kind: AGREEMENTS[0].kind, version: 1 }] })
  await expect(page.getByText("Page 1 of 6")).toBeVisible()
  // Their tab bar must not cover the answers.
  const bar = (await page.locator("nav a[href='/portal/messages']:visible").boundingBox())!
  const button = (await agree(page).boundingBox())!
  expect(button.y + button.height).toBeLessThanOrEqual(bar.y)
})

test("the scan is clean on a page, the signature and the message", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await start(page)
  const scan = async () => (await new AxeBuilder({ page }).include("main").analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ""}`).join()}`)
  expect(await scan()).toEqual([])
  await page.getByRole("button", { name: "I don’t agree" }).click()
  expect(await scan()).toEqual([])
  await page.getByRole("button", { name: "Back to the page" }).click()
  await toSignature(page)
  expect(await scan()).toEqual([])
})
