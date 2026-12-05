/* eslint-disable @typescript-eslint/no-require-imports */
// Local Supabase only; synthetic accounts; never charges a card.
const { execFileSync } = require("node:child_process")
const { randomUUID, createHash } = require("node:crypto")
const { chromium } = require("@playwright/test")
const { createClient } = require("@supabase/supabase-js")

async function run() {
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json"], { encoding: "utf8" }))
  if (status.API_URL !== "http://127.0.0.1:54321") throw new Error("Refusing non-local database")
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const fingerprint = createHash("sha256").update("LOCAL-GUARD-FULL").digest("hex")
  const emails = [0, 1].map(() => `guard-comp-${randomUUID()}@example.test`)
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  let cleanupError
  try {
    for (let i = 0; i < emails.length; i++) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const page = await context.newPage()
      await page.goto("http://localhost:3134/armed-guard-interest")
      await page.getByLabel("Your email address").fill(emails[i])
      await page.getByLabel("Create password").fill("example-password-123")
      await page.getByLabel("Confirm password").fill("example-password-123")
      await page.getByRole("button", { name: "Create account and continue" }).click()
      await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
      await page.getByLabel("Discount code").fill("LOCAL-GUARD-FULL")
      await page.getByRole("button", { name: "Apply", exact: true }).click()
      if (i === 0) {
        await page.getByRole("button", { name: "Complete enrollment — $0" }).click()
        await page.getByText("Your service fee has been waived. No payment was collected.").waitFor({ timeout: 15000 })
        const client = await admin.from("clients").select("id").eq("email", emails[i]).single()
        if (client.error) throw client.error
        const payment = await admin.from("payments").select("amount_cents, status, stripe_session_id").eq("client_id", client.data.id).single()
        if (payment.error || payment.data.amount_cents !== 0 || payment.data.status !== "paid" || payment.data.stripe_session_id !== null) throw new Error("Waiver payment state mismatch")
        await page.getByRole("link", { name: "Start your intake" }).click()
        await page.waitForURL("**/portal/intake", { timeout: 15000 })
      } else {
        await page.getByText("This code has already been used.").waitFor()
      }
      await context.close()
    }
    console.log("PASS: $0 code, waived-fee confirmation, intake access, and one-use rejection; no Stripe checkout")
  } finally {
    await browser.close()
    for (const email of emails) {
      const clients = await admin.from("clients").select("id, profile_id").eq("email", email)
      if (clients.error) throw clients.error
      for (const client of clients.data) {
        const cases = await admin.from("cases").select("id").eq("client_id", client.id)
        if (cases.error) throw cases.error
        for (const kase of cases.data) {
          const claims = await admin.from("promo_code_claims").delete().eq("code_fingerprint", fingerprint).eq("case_id", kase.id)
          if (claims.error) cleanupError = claims.error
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
    }
    if (cleanupError) throw cleanupError
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
