/* eslint-disable @typescript-eslint/no-require-imports */
// Local-only full UI and database test. Uses synthetic accounts and no Stripe charge.
const { execFileSync } = require("node:child_process")
const { randomUUID, createHash } = require("node:crypto")
const { createClient } = require("@supabase/supabase-js")
const { chromium } = require("@playwright/test")

async function main() {
  const args = process.env.QA_SUPABASE_WORKDIR ? ["--workdir", process.env.QA_SUPABASE_WORKDIR] : []
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json", ...args], { encoding: "utf8" }))
  if (status.API_URL !== "http://127.0.0.1:55321") throw Error("Refusing non-isolated database")
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const code = "LOCAL-CONCIERGE-TEST"
  const fingerprint = createHash("sha256").update(code).digest("hex")
  const users = []
  let browser
  const checked = async (q) => { const r = await q; if (r.error) throw r.error; return r.data }
  try {
    for (let i = 0; i < 2; i++) {
      const email = `waiver-${randomUUID()}@example.test`
      const password = "example-password-123"
      const account = await checked(admin.auth.admin.createUser({ email, password, email_confirm: true }))
      users.push({ email, password, id: account.user.id })
      const client = await checked(admin.from("clients").insert({ profile_id: account.user.id, full_name: "Synthetic Waiver Applicant", email }).select("id").single())
      users[i].clientId = client.id
      const kase = await checked(admin.from("cases").insert({ client_id: client.id, application_type: "concealed_carry", service_mode: "concierge", brand: "gln" }).select("id").single())
      users[i].caseId = kase.id
    }
    browser = await chromium.launch({ channel: "chrome", headless: true })
    for (let i = 0; i < users.length; i++) {
      const context = await browser.newContext({ bypassCSP: true })
      const page = await context.newPage()
      await page.goto("http://localhost:3134/auth/login?redirect=%2Fportal%2Fenroll")
      await page.locator("#email").fill(users[i].email)
      await page.locator("input[name=password]").fill(users[i].password)
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
      await page.waitForURL("**/portal/enroll", { timeout: 30000 })
      const card = page.locator("div").filter({ has: page.getByRole("heading", { name: "Full Concierge" }) }).filter({ has: page.getByRole("button", { name: "Have an access code?" }) }).last()
      await card.getByRole("button", { name: "Have an access code?" }).click()
      await page.getByPlaceholder("Access code").fill(code)
      await page.getByRole("button", { name: "Apply", exact: true }).click()
      if (i === 0) {
        await page.waitForURL("**/portal/concierge", { timeout: 30000 })
        const payment = await checked(admin.from("payments").select("amount_cents,status,package_key").eq("case_id", users[i].caseId).single())
        if (payment.amount_cents !== 0 || payment.status !== "paid" || payment.package_key !== "full_concierge") throw Error("Incorrect waiver payment record")
      } else {
        await page.getByText("This code has already been used.").waitFor({ timeout: 30000 })
        const rows = await checked(admin.from("payments").select("id").eq("case_id", users[i].caseId))
        if (rows.length) throw Error("Second case received access")
      }
      await context.close()
    }
    console.log("PASS: Full Concierge access code grants $0 access to one case and rejects another")
  } finally {
    if (browser) await browser.close()
    for (const u of users) {
      if (u.caseId) {
        await admin.from("promo_code_claims").delete().eq("code_fingerprint", fingerprint).eq("case_id", u.caseId)
        await admin.from("payments").delete().eq("case_id", u.caseId)
        await admin.from("cases").delete().eq("id", u.caseId)
      }
      if (u.clientId) await admin.from("clients").delete().eq("id", u.clientId)
      await admin.auth.admin.deleteUser(u.id)
    }
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
