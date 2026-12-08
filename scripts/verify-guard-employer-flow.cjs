/* eslint-disable @typescript-eslint/no-require-imports */
/* Local-only integration test: isolated synthetic data, no real payment or email. */
const { execFileSync } = require("node:child_process")
const { randomBytes } = require("node:crypto")
const { chromium } = require("@playwright/test")
const { createClient } = require("@supabase/supabase-js")
const { PDFDocument } = require("pdf-lib")

async function main() {
  const workdirArgs = process.env.QA_SUPABASE_WORKDIR ? ["--workdir", process.env.QA_SUPABASE_WORKDIR] : []
  const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json", ...workdirArgs], { encoding: "utf8" }))
  if (!["http://127.0.0.1:54321", "http://127.0.0.1:55321"].includes(status.API_URL)) throw Error("Refusing a non-local database")
  const suffix = `-employer${randomBytes(5).toString("hex")}`
  const applicant = `se2018+applicant${suffix}@gmail.com`
  const seededRep = `se2018+sponsor${suffix}@gmail.com`
  const rep = `sponsor${suffix}@example.test`
  const otherRep = `other${suffix}@example.test`
  const company = `Synthetic Guard ${suffix}`
  const seededCompany = `Test Guard Co.${suffix}`
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL: "http://localhost:3134", QA_SUFFIX: suffix, QA_PRECLAIM: "1" }
  let browser
  async function checked(query) { const result = await query; if (result.error) throw result.error; return result.data }
  async function signIn(page, email, password, destination) {
    await page.goto(`http://localhost:3134/auth/login?redirect=${encodeURIComponent(destination)}`)
    await page.locator("#email").fill(email)
    await page.locator("input[name=password]").fill(password)
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    try { await page.waitForURL(`**${destination}`, { timeout: 15000 }) }
    catch (error) { console.error("Sign-in state:", page.url(), (await page.locator("body").innerText()).slice(0, 700)); throw error }
  }
  try {
    const seedOutput = execFileSync("pnpm", ["exec", "tsx", "scripts/seed-sponsor-test.ts"], { env, encoding: "utf8" })
    const seed = JSON.parse(seedOutput.slice(seedOutput.lastIndexOf("\n{") + 1))
    const client = await checked(admin.from("clients").select("id,profile_id").eq("email", applicant).single())
    const caseId = seed.caseId
    // Seeded intake and identity make this a focused employer test. This synthetic
    // payment is local DB state, not evidence of a real Stripe transaction.
    const payment = await checked(admin.from("payments").insert({ client_id: client.id, case_id: caseId, amount_cents: 100000, currency: "usd", type: "full", status: "paid", package_key: "armed_guard", brand: "gln", stripe_session_id: "cs_test_local_employer" }).select("id").single())
    await checked(admin.from("armed_guard_enrollments").insert({ profile_id: client.profile_id, client_id: client.id, case_id: caseId, payment_id: payment.id, status: "paid", employer_support: "yes", guard_registration: "unsure", pistol_license: "unsure" }))
    await checked(admin.from("case_sponsorships").delete().eq("case_id", caseId))

    browser = await chromium.launch({ channel: "chrome", headless: true })
    const staff = await browser.newPage()
    await signIn(staff, "admin@carrypath.test", "Passw0rd!", "/admin/sponsors")
    for (const [id, value] of Object.entries({ companyName: company, repName: "Employer Test", repEmail: rep, applicantEmail: applicant, custodianName: "Test Custodian", custodianLicenseNumber: "TEST-123" })) await staff.locator(`#${id}`).fill(value)
    await staff.getByRole("button", { name: "Create sponsorship" }).click()
    await staff.getByText("Created. Hand these to the representative directly", { exact: false }).waitFor({ timeout: 30000 })
    const result = staff.locator("div").filter({ has: staff.getByText("Created. Hand these to the representative directly", { exact: false }) }).last()
    const invite = await result.locator("code").first().innerText()
    const password = await result.locator("code").nth(1).innerText()
    console.log("PASS staff created a linked employer invitation")

    const applicantApi = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } })
    const login = await applicantApi.auth.signInWithPassword({ email: applicant, password: seed.applicant.tempPassword })
    if (login.error) throw login.error
    const wrongClaim = await applicantApi.rpc("sponsor_accept_invite", { p_token: invite.split("/").pop() })
    if (!wrongClaim.error) throw Error("Applicant could claim an employer invitation")
    console.log("PASS applicant cannot claim the employer invitation")

    const employer = await browser.newPage()
    await employer.goto(invite)
    await employer.getByRole("link", { name: "Sign in", exact: true }).click()
    await employer.locator("#email").fill(rep)
    await employer.locator("input[name=password]").fill(password)
    await employer.getByRole("button", { name: "Sign in", exact: true }).click()
    await employer.waitForURL(/\/(invite|sponsor)(\/|$)/, { timeout: 30000 })
    if (!employer.url().includes("/invite/")) await employer.goto(invite)
    await employer.getByRole("button", { name: "Continue to the sponsor portal" }).click()
    await employer.waitForURL("**/sponsor/**", { timeout: 30000 })
    await employer.getByText("This file isn't available to you", { exact: false }).waitFor()
    console.log("PASS employer denied access before consent")

    const worker = await browser.newPage()
    await signIn(worker, applicant, seed.applicant.tempPassword, "/portal/armed-guard")
    await worker.getByText("Your armed guard workspace", { exact: true }).waitFor()
    await worker.getByRole("link", { name: /My intake/ }).first().waitFor()
    await worker.getByText("What documents should I start gathering?").waitFor()
    console.log("PASS paid guard workspace and document guidance render for the applicant")
    await worker.getByText("Your sponsor needs your OK").waitFor()
    await worker.getByRole("link", { name: /Review & decide/ }).click()
    await worker.waitForURL("**/portal/sponsor")
    await worker.getByLabel("Type your full name to consent").fill("Marcus Powell")
    await worker.getByRole("button", { name: /I consent/ }).click()
    await worker.getByRole("button", { name: "Withdraw access" }).waitFor({ timeout: 30000 })
    console.log("PASS applicant saw and granted informed consent")
    const companyRow = await checked(admin.from("sponsors").select("id").eq("legal_name", company).single())
    const second = await admin.auth.admin.createUser({ email: otherRep, password: "example-password-456", email_confirm: true })
    if (second.error) throw second.error
    await checked(admin.from("profiles").update({ role: "sponsor", sponsor_id: companyRow.id }).eq("id", second.data.user.id))
    const otherApi = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } })
    const otherLogin = await otherApi.auth.signInWithPassword({ email: otherRep, password: "example-password-456" })
    if (otherLogin.error) throw otherLogin.error
    for (const view of ["sponsor_case_scope", "sponsor_requirement_feed", "sponsor_document_feed"]) {
      const rows = await checked(otherApi.from(view).select("case_id").eq("case_id", caseId))
      if (rows.length) throw Error(`Another representative could access ${view}`)
    }
    const wrongRepClaim = await otherApi.rpc("sponsor_accept_invite", { p_token: invite.split("/").pop() })
    if (!wrongRepClaim.error) throw Error("Wrong representative could claim the invitation")
    console.log("PASS another representative at the same company cannot access this case")
    await employer.reload()
    console.log("Employer after consent:", (await employer.locator("body").innerText()).slice(0, 650))
    await employer.getByRole("heading", { name: "Start with your company profile" }).waitFor({ timeout: 30000 })
    console.log("PASS employer can enter the company portal after consent")
    for (const [name, value] of Object.entries({ agency_license_number: "TEST-AGENCY", agency_license_expires: "2030-01-01", custodian_name: "Test Custodian", custodian_license_number: "TEST-123", business_street: "1 Test Avenue", business_city: "New York", business_state: "NY", business_zip: "10001", business_phone: "2125550100", business_type: "Security" })) await employer.locator(`#cp-${name}`).fill(value)
    await employer.getByRole("button", { name: "Save company profile" }).click()
    await employer.getByRole("heading", { name: "Your company packet" }).waitFor({ timeout: 30000 })
    console.log("PASS employer completed its company profile and opened its packet")

    await worker.goto("http://localhost:3134/portal/armed-guard")
    await worker.getByRole("heading", { name: "Your application checklist" }).waitFor({ timeout: 30000 })
    if (process.env.QA_SCREENSHOT_DIR) await worker.screenshot({ path: `${process.env.QA_SCREENSHOT_DIR}/guard-desktop.png`, fullPage: false })
    console.log("PASS applicant can see the prepared guard checklist")
    await worker.goto("http://localhost:3134/portal/people?tab=references")
    await worker.waitForURL("**/portal/people?tab=references")
    await worker.getByRole("tab", { name: /references/i }).waitFor()
    await worker.goto("http://localhost:3134/portal/people?tab=household")
    await worker.waitForURL("**/portal/people?tab=household")
    await worker.getByRole("tab", { name: /household/i }).waitFor()
    console.log("PASS shared reference and household roster destinations are reachable")
    await worker.goto("http://localhost:3134/portal/sponsor")
    await worker.getByRole("button", { name: "Withdraw access" }).waitFor()

    const popupPromise = employer.waitForEvent("popup", { timeout: 30000 })
    await employer.getByRole("button", { name: "Pre-filled form" }).click()
    let popup
    try { popup = await popupPromise }
    catch (error) { console.error("Company form state:", (await employer.locator("body").innerText()).slice(-1800)); throw error }
    await popup.waitForLoadState("domcontentloaded")
    const response = await employer.request.get(popup.url())
    if (!response.ok()) throw Error("Pre-filled company form download failed")
    const pdf = await PDFDocument.load(await response.body())
    for (const field of ["Name of Applicant Last Name First Name MI", "Address Street City or Town Slate Zip Code", "Date of Birth", "Social Security No"]) {
      if (pdf.getForm().getTextField(field).getText()) throw Error(`Private applicant field was filled: ${field}`)
    }
    if (pdf.getForm().getTextField("Name of Company Seeking Permit for Applicant").getText() !== company) throw Error("Company name missing from company form")
    await popup.close()
    console.log("PASS company PDF downloads with company data and blank personal fields")

    const letter = employer.locator("div.rounded-lg.border").filter({ hasText: "SPN-02" }).first()
    await letter.locator("input[type=file]").setInputFiles("assets/form-templates/letter-of-necessity.pdf")
    const uploadError = employer.getByText(/Couldn't record the upload|Upload failed|Couldn't attach the upload/)
    const uploadResult = await Promise.race([
      letter.getByText("Received", { exact: false }).waitFor({ timeout: 30000 }).then(() => "received"),
      uploadError.waitFor({ timeout: 30000 }).then(() => "error"),
    ])
    if (uploadResult === "error") throw Error(`Upload UI: ${await uploadError.first().innerText()}`)
    try { await letter.getByText("Received", { exact: false }).waitFor({ timeout: 30000 }) }
    catch (error) { console.error("Upload state:", (await employer.locator("body").innerText()).slice(-2400)); throw error }
    const saved = await checked(admin.from("documents").select("id,status,req_code,file_path").eq("case_id", caseId).eq("req_code", "SPN-02").single())
    if (saved.status !== "pending" || !saved.file_path) throw Error("Employer upload was not attached for review")
    console.log("PASS employer upload attaches to the correct case for staff review")

    const repUsers = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (repUsers.error) throw repUsers.error
    const repId = repUsers.data.users.find(user => user.email === rep)?.id
    if (!repId) throw Error("Test representative not found")
    const audited = await checked(admin.from("activity_log").select("action,actor").eq("case_id", caseId).in("action", ["sponsor.company_profile_saved", "sponsor.company_form_prefilled", "sponsor.document_uploaded"]))
    for (const action of ["sponsor.company_profile_saved", "sponsor.company_form_prefilled", "sponsor.document_uploaded"]) {
      if (!audited.some(row => row.action === action && row.actor === repId)) throw Error(`Missing or incorrectly attributed audit event: ${action}`)
    }
    console.log("PASS company profile, form and upload actions are attributed to the employer")

    await staff.goto(`http://localhost:3134/admin/cases/${caseId}?tab=documents`)
    const reviewGroup = staff.locator("section").filter({ hasText: "SPN-02" }).first()
    await reviewGroup.getByRole("button", { name: "Approve" }).click()
    await staff.getByText(/Approved —/).first().waitFor({ timeout: 30000 })
    const reviewed = await checked(admin.from("documents").select("status").eq("id", saved.id).single())
    const requirement = await checked(admin.from("case_requirements").select("status,document_id").eq("case_id", caseId).eq("req_code", "SPN-02").single())
    if (reviewed.status !== "approved" || requirement.status !== "satisfied" || requirement.document_id !== saved.id) throw Error("Staff review did not update the employer requirement")
    await employer.reload()
    await employer.locator("div.rounded-lg.border").filter({ hasText: "SPN-02" }).first().getByText("Accepted", { exact: false }).waitFor()
    console.log("PASS staff review updates the case and employer's packet")

    worker.once("dialog", dialog => dialog.accept())
    await worker.getByRole("button", { name: "Withdraw access" }).click()
    await worker.getByText(/wants to help with your file/).waitFor({ timeout: 30000 })
    await employer.reload()
    await employer.getByText("This file isn't available to you", { exact: false }).waitFor()
    console.log("PASS applicant can withdraw employer access")
  } finally {
    if (browser) await browser.close()
    const clients = await checked(admin.from("clients").select("id").eq("email", applicant))
    for (const c of clients) {
      const cases = await checked(admin.from("cases").select("id").eq("client_id", c.id))
      for (const kase of cases) {
        const files = await checked(admin.from("documents").select("file_path").eq("case_id", kase.id))
        const paths = files.map(f => f.file_path).filter(Boolean)
        const prefills = await checked(admin.storage.from("documents").list(`clients/${c.id}/sponsor-prefill`))
        paths.push(...prefills.map(f => `clients/${c.id}/sponsor-prefill/${f.name}`))
        if (paths.length) await checked(admin.storage.from("documents").remove(paths))
        for (const table of ["armed_guard_enrollments", "payments", "case_sponsorships"]) await checked(admin.from(table).delete().eq("case_id", kase.id))
        await checked(admin.from("cases").delete().eq("id", kase.id))
      }
      await checked(admin.from("clients").delete().eq("id", c.id))
    }
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (users.error) throw users.error
    for (const user of users.data.users.filter(u => [applicant, seededRep, rep, otherRep].includes(u.email))) {
      const removed = await admin.auth.admin.deleteUser(user.id)
      if (removed.error) throw removed.error
    }
    for (const name of [company, seededCompany]) await checked(admin.from("sponsors").delete().eq("legal_name", name))
    console.log("Cleaned isolated local test records")
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
