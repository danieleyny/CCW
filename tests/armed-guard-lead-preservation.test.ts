import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it, vi } from "vitest"
import { adminClient, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: async () => "gln" }))
vi.mock("@/lib/email", () => ({ sendEmail: async () => ({ skipped: true }) }))
vi.mock("@/lib/email/template", () => ({ renderEmail: () => ({ html: "", text: "" }) }))
vi.mock("@/lib/formspree", () => ({ notifyFormspree: async () => {} }))
vi.mock("@/lib/marketing/eligibility-followup", () => ({ sendEligibilityFollowup: async () => {} }))
import { captureLead } from "@/app/(marketing)/actions"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let caseId = "", clientId = ""

describe.skipIf(!reachable)("existing lead preservation (local only)", () => {
  afterAll(async () => {
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
    if (clientId) await admin.from("clients").delete().eq("id", clientId)
  })
  it("adds the guard inquiry without overwriting a prior lead's name, phone or eligibility", async () => {
    const email = `prior-${randomUUID()}@example.test`
    const prior = await admin.from("clients").insert({ full_name: "Original Name", email, phone: "2125550134", track: "resident", current_stage: "lead", signup_brand: "gln", eligibility: { existing: "preserve" } }).select("id").single()
    if (!prior.data) throw new Error("Test lead creation failed")
    clientId = prior.data.id
    const kase = await admin.from("cases").insert({ client_id: clientId, stage: "lead", brand: "gln" }).select("id").single()
    if (!kase.data) throw new Error("Test case creation failed")
    caseId = kase.data.id
    const data = new FormData()
    for (const [key, value] of Object.entries({ name: "New Name", email, phone: "2125550199", source: "armed_guard_interest", track: "non_resident", message: "Guard inquiry", eligibility: "{}" })) data.set(key, value)
    expect((await captureLead({}, data)).ok).toBe(true)
    const stored = await admin.from("clients").select("full_name, phone, eligibility, track").eq("id", clientId).single()
    expect(stored.data).toMatchObject({ full_name: "Original Name", phone: "2125550134", eligibility: { existing: "preserve" }, track: "resident" })
    const task = await admin.from("tasks").select("description").eq("case_id", caseId).eq("description", "Guard inquiry")
    expect(task.data).toHaveLength(1)
  })
})
