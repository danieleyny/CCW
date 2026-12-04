import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { adminClient, anonClientFor, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let caseId = ""
let enrollmentId = ""

describe.skipIf(!reachable)("armed guard enrollment RLS (local only)", () => {
  beforeAll(async () => {
    const { data: client, error } = await admin.from("clients").select("id, profile_id").eq("email", "client1@carrypath.test").single()
    if (error || !client?.profile_id) throw error ?? new Error("Seed client missing")
    const result = await admin.from("cases").insert({ client_id: client.id, stage: "lead" }).select("id").single()
    if (result.error || !result.data) throw result.error ?? new Error("Test case creation failed")
    caseId = result.data.id
    const enrollment = await admin.from("armed_guard_enrollments").insert({
      case_id: caseId, client_id: client.id, profile_id: client.profile_id,
      employer_name: "Example Security", residence: "nyc", employer_support: "unsure",
      guard_registration: "yes", pistol_license: "unsure",
    }).select("id").single()
    if (enrollment.error || !enrollment.data) throw enrollment.error ?? new Error("Test enrollment creation failed")
    enrollmentId = enrollment.data.id
  })
  afterAll(async () => {
    if (enrollmentId) await admin.from("armed_guard_enrollments").delete().eq("id", enrollmentId)
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
  })

  it("allows the owner to see the enrollment, not another customer", async () => {
    const owner = await anonClientFor("client1@carrypath.test")
    const other = await anonClientFor("client2@carrypath.test")
    const mine = await owner.from("armed_guard_enrollments").select("id").eq("id", enrollmentId)
    const theirs = await other.from("armed_guard_enrollments").select("id").eq("id", enrollmentId)
    expect(mine.data).toHaveLength(1)
    expect(theirs.data).toHaveLength(0)
  })

  it("does not let the owner mark their own enrollment paid", async () => {
    const owner = await anonClientFor("client1@carrypath.test")
    await owner.from("armed_guard_enrollments").update({ status: "paid" }).eq("id", enrollmentId)
    const stored = await admin.from("armed_guard_enrollments").select("status").eq("id", enrollmentId).single()
    expect(stored.data?.status).toBe("pending")
  })
})
