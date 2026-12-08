/* eslint-disable @typescript-eslint/no-require-imports */
// Local Supabase only; synthetic accounts; never charges a card.
const { execFileSync } = require("node:child_process")
const { randomUUID, createHash } = require("node:crypto")
const { chromium } = require("@playwright/test")
const { createClient } = require("@supabase/supabase-js")

async function run() {
  const workdirArgs = process.env.QA_SUPABASE_WORKDIR ? ["--workdir", process.env.QA_SUPABASE_WORKDIR] : []
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json", ...workdirArgs], { encoding: "utf8" }))
  if (!["http://127.0.0.1:54321", "http://127.0.0.1:55321"].includes(status.API_URL)) throw new Error("Refusing non-local database")
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const fingerprint = createHash("sha256").update("LOCAL-GUARD-FULL").digest("hex")
  const emails = [0, 1].map(() => `guard-comp-${randomUUID()}@example.test`)
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  let cleanupError
  try {
    for (let i = 0; i < emails.length; i++) {
      // This harness uses a production build with an HTTP loopback Supabase, which
      // production CSP intentionally blocks. Bypass CSP only in this isolated
      // browser test; deployed CSP remains unchanged and needs separate coverage.
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true })
      const page = await context.newPage()
      page.on("requestfailed", request => {
        const url = new URL(request.url())
        console.error("Local browser request failed:", url.origin, request.failure()?.errorText)
      })
      page.on("console", message => {
        if (message.type() === "error") console.error("Local browser error:", message.text().slice(0, 250))
      })
      await page.goto("http://localhost:3134/armed-guard-interest")
      await page.getByLabel("Your email address").fill(emails[i])
      await page.getByLabel("Create password").fill("example-password-123")
      await page.getByLabel("Confirm password").fill("example-password-123")
      await page.getByRole("button", { name: "Create account and continue to payment" }).click()
      await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
      const toggle = page.getByRole("button", { name: "Have a discount code?" })
      if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click()
      await page.getByLabel("Discount code").fill("LOCAL-GUARD-FULL")
      await page.getByRole("button", { name: "Apply", exact: true }).click()
      if (i === 0) {
        await page.getByRole("button", { name: "Complete enrollment — $0" }).click()
        await page.waitForURL("**/portal/intake", { timeout: 30000 })
        const client = await admin.from("clients").select("id").eq("email", emails[i]).single()
        if (client.error) throw client.error
        const payment = await admin.from("payments").select("amount_cents, status, stripe_session_id").eq("client_id", client.data.id).single()
        if (payment.error || payment.data.amount_cents !== 0 || payment.data.status !== "paid" || payment.data.stripe_session_id !== null) throw new Error("Waiver payment state mismatch")
        // Prove the credentials work in a fresh session, rather than relying on
        // the session created automatically by signup.
        await context.clearCookies()
        await page.goto("http://localhost:3134/auth/login?redirect=%2Fportal%2Farmed-guard")
        await page.locator("#email").fill(emails[i])
        await page.locator("input[name=password]").fill("example-password-123")
        await page.getByRole("button", { name: "Sign in", exact: true }).click()
        await page.waitForURL("**/portal/armed-guard", { timeout: 30000 })
        console.log("PASS newly created guard account signs in with its own credentials")
        await page.goto("http://localhost:3134/portal/armed-guard")
        await page.getByText("Your armed guard workspace", { exact: true }).waitFor({ timeout: 15000 })
        await page.getByRole("heading", { name: "Employer paperwork" }).waitFor()
        if (process.env.QA_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.QA_SCREENSHOT_DIR}/guard-mobile.png`, fullPage: false })
        if (process.env.GUARD_WAIVER_ONLY !== "1") {
        const uploads = [
          ["Proof of residence, if available", "proof_residence", "assets/form-templates/forms-company.pdf"],
          ["Social Security card, if available", "social_security_card", "assets/form-templates/forms-company.pdf"],
          ["New York lifetime driving abstract, if available", "driving_abstract", "assets/form-templates/forms-company.pdf"],
          ["Company Carry Guard application", "carry_guard_company_form", "assets/form-templates/forms-company.pdf"],
          ["Employer letter of necessity", "letter_of_necessity", "assets/form-templates/letter-of-necessity.pdf"],
          ["20-hour worksheet", "sponsor_hours_worksheet", "assets/form-templates/forms-company.pdf"],
        ]
        for (const [label, type, fixture] of uploads) {
          const card = page.locator(".document-uploader").filter({ hasText: label })
          await card.locator('input[type="file"]').first().setInputFiles(fixture)
          try { await card.getByRole("link", { name: "View" }).waitFor({ timeout: 12000 }) }
          catch { throw new Error(`${label}: upload did not become viewable; card says: ${await card.innerText()}`) }
          const rows = await admin.from("documents").select("status, req_code, file_path").eq("client_id", client.data.id).eq("type", type)
          if (rows.error || rows.data?.length !== 1 || rows.data[0].status !== "pending" || rows.data[0].req_code !== null) throw rows.error ?? new Error(`${label}: document was not saved as pending supporting evidence`)
          const viewUrl = await card.getByRole("link", { name: "View" }).getAttribute("href")
          if (!viewUrl || !(await page.request.get(viewUrl)).ok()) throw new Error(`${label}: uploaded document could not be viewed`)
        }
        // Complete the synthetic intake through its real UI, including employer
        // contact and custodian information. Nothing is sent to NYPD.
        const enrollment = await admin.from("armed_guard_enrollments").select("case_id").eq("client_id", client.data.id).single()
        if (enrollment.error) throw enrollment.error
        const caseId = enrollment.data.case_id
        await page.goto("http://localhost:3134/portal/intake")
        await page.getByLabel("Birth month").selectOption("01")
        await page.getByLabel("Birth day").fill("01")
        await page.getByLabel("Birth year").fill("1990")
        await page.getByLabel("Residence", { exact: true }).selectOption("nyc")
        await page.getByPlaceholder("Company name, if known").fill("Example Security")
        await page.getByLabel("Employer contact name").fill("Example Representative")
        await page.getByLabel("Employer contact email").fill("representative@example.test")
        await page.getByLabel("Company gun custodian's name").fill("Example Custodian")
        await page.getByLabel("Gun custodian's license number").fill("EXAMPLE-123")
        await page.getByLabel("Permission to contact employer").selectOption("no")
        await page.getByLabel("Employer support").selectOption("yes")
        await page.getByLabel("Other pistol license").selectOption("no")
        await page.getByRole("button", { name: /^Next:/ }).click()
        await page.getByLabel("Full name as shown on your ID").fill("Synthetic Test Applicant")
        await page.getByRole("button", { name: /^Next:/ }).click()
        await page.getByRole("heading", { name: "Household & safeguard" }).waitFor()
        await page.getByRole("button", { name: /^Next:/ }).click()
        await page.getByText("NYPD disclosures", { exact: false }).first().waitFor()
        const groups = page.getByRole("radiogroup")
        for (let j = 0; j < await groups.count(); j++) await groups.nth(j).getByRole("radio", { name: "No", exact: true }).click()
        await page.getByRole("button", { name: /^Next:/ }).click()
        await page.getByRole("heading", { name: "Carry-specific & history" }).waitFor()
        await page.getByRole("button", { name: /^Next:/ }).click()
        await page.getByRole("button", { name: "Complete my intake" }).click()
        await page.getByText("Your intake is complete").first().waitFor({ timeout: 30000 })
        const saved = await admin.from("intake_sessions").select("completed_at,answers").eq("case_id", caseId).single()
        if (saved.error || !saved.data.completed_at) throw saved.error ?? new Error("Intake was not marked complete")
        if (saved.data.answers.guardCustodianName !== "Example Custodian" || saved.data.answers.guardCustodianLicenseNumber !== "EXAMPLE-123" || saved.data.answers.guardContactPermission !== "no") throw new Error("Employer contact or custodian details did not round-trip")
        const tasks = await admin.from("tasks").select("id").eq("case_id", caseId).eq("title", "Review armed guard intake and employer")
        if (tasks.error || tasks.data.length !== 1) throw tasks.error ?? new Error("Guard intake review task missing or duplicated")
        const kase = await admin.from("cases").select("license_track").eq("id", caseId).single()
        if (kase.error || kase.data.license_track !== "sponsored_unresolved") throw kase.error ?? new Error("Unconfirmed employer did not hold the category")
        }
      } else {
        await page.getByText("This code has already been used.").waitFor()
      }
      await context.close()
    }
    console.log(process.env.GUARD_WAIVER_ONLY === "1" ? "PASS: $0 code, account login, direct intake, workspace and one-use rejection; uploads not tested" : "PASS: $0 code, account login, six uploads and views, all intake steps, employer hold, task, and one-use rejection; no Stripe checkout")
  } finally {
    await browser.close()
    for (const email of emails) {
      const clients = await admin.from("clients").select("id, profile_id").eq("email", email)
      if (clients.error) throw clients.error
      for (const client of clients.data) {
        const cases = await admin.from("cases").select("id").eq("client_id", client.id)
        if (cases.error) throw cases.error
        for (const kase of cases.data) {
          const files = await admin.from("documents").select("file_path").eq("case_id", kase.id)
          if (files.error) cleanupError = files.error
          const paths = (files.data ?? []).map((file) => file.file_path).filter(Boolean)
          if (paths.length) {
            const removedFiles = await admin.storage.from("documents").remove(paths)
            if (removedFiles.error) cleanupError = removedFiles.error
          }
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
