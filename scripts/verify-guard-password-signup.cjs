/* eslint-disable @typescript-eslint/no-require-imports */
// Local-only browser verification. Start the app against local Supabase first.
const { execFileSync } = require("node:child_process")
const { randomUUID } = require("node:crypto")
const { chromium } = require("@playwright/test")
const { createClient } = require("@supabase/supabase-js")

async function run() {
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json"], { encoding: "utf8" }))
  if (status.API_URL !== "http://127.0.0.1:54321") throw new Error("Refusing non-local database")
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const email = `guard-browser-${randomUUID()}@example.test`
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  let cleanupFailure
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await page.goto("http://localhost:3133/armed-guard-interest")
    await page.getByLabel("Your email address").fill(email)
    await page.getByLabel("Create password").fill("example-password-123")
    await page.getByLabel("Confirm password").fill("different-password-123")
    await page.getByRole("button", { name: "Create account and continue to payment" }).click()
    await page.getByRole("alert").getByText("Your passwords don't match. Please try again.").waitFor()
    await page.getByLabel("Confirm password").fill("example-password-123")
    await page.getByRole("button", { name: "Create account and continue to payment" }).click()
    await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
    await page.getByRole("heading", { name: "Complete your armed guard enrollment" }).waitFor()
    await page.getByText("Limited test checkout", { exact: true }).waitFor()
    await page.context().clearCookies()
    await page.goto("http://localhost:3133/auth/login?redirect=%2Fportal%2Farmed-guard")
    await page.getByLabel("Email", { exact: true }).fill(email)
    await page.getByLabel("Password", { exact: true }).fill("example-password-123")
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
    await page.getByRole("heading", { name: "Complete your armed guard enrollment" }).waitFor()
    console.log("PASS: mobile signup, password mismatch, guard checkout, test-code prompt and password sign-in")
  } finally {
    await browser.close()
    // Remove only the unique synthetic local test fixture; never target live data.
    const clients = await admin.from("clients").select("id, profile_id").eq("email", email)
    if (clients.error) throw clients.error
    for (const client of clients.data) {
      const cases = await admin.from("cases").select("id").eq("client_id", client.id)
      if (cases.error) throw cases.error
      for (const kase of cases.data) {
        const payments = await admin.from("payments").delete().eq("case_id", kase.id)
        if (payments.error) cleanupFailure = payments.error
        const removed = await admin.from("cases").delete().eq("id", kase.id)
        if (removed.error) cleanupFailure = removed.error
      }
      const removed = await admin.from("clients").delete().eq("id", client.id)
      if (removed.error) cleanupFailure = removed.error
      if (client.profile_id) {
        const user = await admin.auth.admin.deleteUser(client.profile_id)
        if (user.error) cleanupFailure = user.error
      }
    }
    if (cleanupFailure) throw cleanupFailure
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1 })
