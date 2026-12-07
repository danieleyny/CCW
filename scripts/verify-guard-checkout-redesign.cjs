/* eslint-disable @typescript-eslint/no-require-imports */
// Local Supabase only. Creates one synthetic account; never charges a card.
const { execFileSync } = require("node:child_process")
const { randomUUID, createHash } = require("node:crypto")
const { chromium } = require("@playwright/test")
const { createClient } = require("@supabase/supabase-js")

async function run() {
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json"], { encoding: "utf8" }))
  if (status.API_URL !== "http://127.0.0.1:54321") throw new Error("Refusing non-local database")
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const email = `guard-payment-${randomUUID()}@example.test`
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  let cleanupError
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await page.goto("http://localhost:3134/armed-guard-interest")
    await page.getByLabel("Your email address").fill(email)
    await page.getByLabel("Create password").fill("example-password-123")
    await page.getByLabel("Confirm password").fill("example-password-123")
    await page.getByRole("button", { name: "Create account and continue to payment" }).click()
    await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
    await page.getByRole("heading", { name: "Complete your armed guard enrollment" }).waitFor()
    await page.getByText("Limited test checkout").waitFor()
    if (await page.getByRole("button", { name: "Switch account" }).count()) throw new Error("Full account actions visible")
    await page.getByRole("link", { name: "Contact us" }).waitFor()
    if (await page.locator("body").evaluate(el => el.scrollWidth > window.innerWidth)) throw new Error("Mobile horizontal overflow")
    await page.getByLabel("Discount code").fill("BAD-CODE")
    await page.getByRole("button", { name: "Apply", exact: true }).click()
    await page.getByText("That discount code isn't valid for this service.").waitFor()
    const fingerprint = createHash("sha256").update("LOCAL-GUARD-TEST").digest("hex")
    const before = await admin.from("promo_code_claims").select("case_id", { count: "exact", head: true }).eq("code_fingerprint", fingerprint)
    if (before.error) throw before.error
    await page.getByLabel("Discount code").fill("LOCAL-GUARD-TEST")
    await page.getByRole("button", { name: "Apply", exact: true }).click()
    await page.getByText("Code applied").waitFor()
    await page.getByRole("button", { name: "Pay $750 securely" }).waitFor()
    const after = await admin.from("promo_code_claims").select("case_id", { count: "exact", head: true }).eq("code_fingerprint", fingerprint)
    if (after.error || before.count !== after.count) throw new Error("Preview wrote a claim")
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: "/tmp/guard-payment-mobile.png" })
    await page.setViewportSize({ width: 320, height: 800 })
    if (await page.locator("body").evaluate(el => el.scrollWidth > window.innerWidth)) throw new Error("320px horizontal overflow")
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: "/tmp/guard-payment-desktop.png" })
    await page.goto("http://localhost:3134/portal/checklist")
    await page.waitForURL("**/portal/armed-guard")
    await page.goto("http://localhost:3134/portal/messages")
    if (new URL(page.url()).pathname !== "/portal/messages") throw new Error("Messages blocked")
    console.log("PASS: mobile and desktop checkout; invalid and valid preview; no preview claim; unpaid redirect; support access")
  } finally {
    await browser.close()
    const clients = await admin.from("clients").select("id, profile_id").eq("email", email)
    if (clients.error) throw clients.error
    for (const client of clients.data) {
      const cases = await admin.from("cases").select("id").eq("client_id", client.id)
      if (cases.error) throw cases.error
      for (const kase of cases.data) {
        const payments = await admin.from("payments").delete().eq("case_id", kase.id)
        if (payments.error) cleanupError = payments.error
        const removed = await admin.from("cases").delete().eq("id", kase.id)
        if (removed.error) cleanupError = removed.error
      }
      const removed = await admin.from("clients").delete().eq("id", client.id)
      if (removed.error) cleanupError = removed.error
      if (client.profile_id) {
        const user = await admin.auth.admin.deleteUser(client.profile_id)
        if (user.error) cleanupError = user.error
      }
    }
    if (cleanupError) throw cleanupError
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
