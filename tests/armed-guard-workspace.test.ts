import { describe, expect, it, vi, beforeEach } from "vitest"
import { readFileSync } from "node:fs"

const mocks = vi.hoisted(() => ({ rematerialize: vi.fn() }))
vi.mock("@/lib/requirements/rematerialize", () => ({ rematerializeCase: mocks.rematerialize }))
import { prepareGuardChecklist } from "@/lib/armed-guard/prepare-checklist"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { guardIdentityIssues, wizardAnswersSchema } from "@/lib/intake/schema"
import { FACTS } from "@/lib/facts/registry"
import { isGuardRequirementOnHold } from "@/lib/armed-guard/review-holds"

function fakeDb(opts: { sponsor?: boolean; completed?: boolean; otherLicense?: boolean; residence?: string; state?: string; existingTrack?: string; updateFails?: boolean } = {}) {
  const updates: unknown[] = []
  const data: Record<string, unknown> = {
    cases: { license_track: opts.existingTrack ?? "sponsored_unresolved" },
    intake_sessions: { completed_at: opts.completed === false ? null : "2026-01-01", answers: { residence: opts.residence ?? "nyc", legalState: opts.state ?? "NY", ...(opts.otherLicense === undefined ? {} : { otherPistolLicense: opts.otherLicense }) } },
    case_sponsorships: opts.sponsor === false ? null : { id: "sponsor" },
  }
  const db = { from(table: string) {
    let updating = false
    const chain: Record<string, unknown> = {}
    for (const method of ["select", "eq", "is", "limit"]) chain[method] = () => chain
    chain.update = (value: unknown) => { updates.push(value); updating = true; return chain }
    chain.maybeSingle = async () => updating ? { data: opts.updateFails ? null : { id: "case" }, error: null } : { data: data[table], error: null }
    return chain
  } }
  return { db: db as unknown as SupabaseClient<Database>, updates }
}

describe("direct guard checklist handoff", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.rematerialize.mockResolvedValue({ applicable: 10 }) })
  it("does not create a checklist without real employer sponsorship", async () => {
    const { db, updates } = fakeDb({ sponsor: false, otherLicense: false })
    expect((await prepareGuardChecklist(db, "case")).error).toMatch(/sponsorship/i)
    expect(mocks.rematerialize).not.toHaveBeenCalled()
    expect(updates).toHaveLength(0)
  })
  it("does not turn unanswered license information into a no", async () => {
    const { db } = fakeDb()
    expect((await prepareGuardChecklist(db, "case")).error).toMatch(/pistol license/i)
    expect(mocks.rematerialize).not.toHaveBeenCalled()
  })
  it("prepares the existing guard requirements and updates only the unresolved case", async () => {
    const { db, updates } = fakeDb({ otherLicense: false })
    expect(await prepareGuardChecklist(db, "case")).toEqual({ ok: true, track: "carry_guard" })
    expect(mocks.rematerialize).toHaveBeenCalledOnce()
    expect(updates).toContainEqual({ license_track: "carry_guard", application_type: "carry_guard" })
  })
  it("does not classify a case if no requirements were generated", async () => {
    mocks.rematerialize.mockResolvedValue({ applicable: 0 })
    const { db, updates } = fakeDb({ otherLicense: true })
    expect((await prepareGuardChecklist(db, "case")).error).toMatch(/no application requirements/i)
    expect(updates).toHaveLength(0)
  })
  it("does not assume an out-of-state applicant's category", async () => {
    const { db, updates } = fakeDb({ residence: "non_resident", state: "NJ", otherLicense: false })
    expect((await prepareGuardChecklist(db, "case")).error).toMatch(/staff review/i)
    expect(updates).toHaveLength(0)
  })
})

describe("guard portal safeguards", () => {
  it("does not treat the signup placeholder as an applicant's legal name", () => {
    const source = { client: { fullName: "Armed guard applicant" }, intake: {} } as Parameters<NonNullable<(typeof FACTS)[number]["from"]>>[0]
    expect(FACTS.find((fact) => fact.key === "applicant.legalFirstName")?.from?.(source)).toBeUndefined()
    expect(FACTS.find((fact) => fact.key === "applicant.legalLastName")?.from?.(source)).toBe("")
  })
  it("collects a name and never assumes the state for an outside-NYC applicant", () => {
    expect(guardIdentityIssues({ residence: "non_resident" })).toHaveLength(2)
    const answers = wizardAnswersSchema.parse({ residence: "non_resident", legalState: "NJ", guardFullName: "Example Applicant", guardEmployerName: "Example Security" })
    expect(guardIdentityIssues(answers)).toEqual([])
    expect(answers.guardEmployerName).toBe("Example Security")
  })
  it("retains optional employer contact details and explicit contact preference", () => {
    const raw = { guardContactName: "Example Contact", guardContactRole: "Custodian", guardContactEmail: "contact@example.test", guardContactPhone: "212-555-0100", guardContactPermission: "no" }
    expect(wizardAnswersSchema.parse(raw)).toMatchObject(raw)
    expect(wizardAnswersSchema.parse({ guardContactName: "Example" }).guardContactPermission).toBeUndefined()
    expect(wizardAnswersSchema.safeParse({ guardContactPermission: "automatic" }).success).toBe(false)
    const review = readFileSync("components/admin/intake-review.tsx", "utf8")
    for (const key of Object.keys(raw)) expect(review).toContain(`a.${key}`)
  })
  it("retains separate optional gun-custodian details for staff review", () => {
    const raw = { guardCustodianName: "Example Custodian", guardCustodianLicenseNumber: "EX-123" }
    expect(wizardAnswersSchema.parse(raw)).toMatchObject(raw)
    expect(wizardAnswersSchema.parse({}).guardCustodianName).toBeUndefined()
    const review = readFileSync("components/admin/intake-review.tsx", "utf8")
    for (const key of Object.keys(raw)) expect(review).toContain(`a.${key}`)
    expect(wizardAnswersSchema.safeParse({ guardCustodianLicenseNumber: "x".repeat(121) }).success).toBe(false)
  })
  it("provides guidance and an upload option for the child-support certification", () => {
    const page = readFileSync("app/portal/armed-guard/page.tsx", "utf8")
    expect(page).toContain('type: "child_support_cert"')
    expect(page).toContain("When should I take the 47-hour course?")
    expect(page).toContain("guide={item.guide}")
    expect(page).not.toContain("↗")
  })
  it("holds the outdated exemption form without changing other requirements", () => {
    expect(isGuardRequirementOnHold("PLE-01")).toBe(true)
    expect(isGuardRequirementOnHold("FRM-01")).toBe(false)
    expect(readFileSync("components/portal/requirement-card.tsx", "utf8")).toContain("isGuardRequirementOnHold(item.reqCode)")
    expect(readFileSync("app/portal/requirements/actions.ts", "utf8")).toContain("isGuardRequirementOnHold(reqCode)")
    expect(readFileSync("app/instructor/cases/actions.ts", "utf8")).toContain('isGuardRequirementOnHold("PLE-01")')
  })
  it("shows specific validation issues and a direct route back to the right step", () => {
    const src = readFileSync("components/portal/intake/intake-wizard.tsx", "utf8")
    expect(src).toContain('role="alert"')
    expect(src).toContain("Go to step")
    expect(src).toContain("Open my workspace")
  })
  it("checks paid access before rendering the guard workspace or recording documents", () => {
    expect(readFileSync("app/portal/armed-guard/page.tsx", "utf8")).toContain("!access.allowed")
    expect(readFileSync("app/portal/actions.ts", "utf8")).toContain("guardCaseAccess(input.caseId)")
  })
  it("keeps guard navigation on supported destinations, not the CCW path selector", () => {
    const nav = readFileSync("components/portal/portal-nav.tsx", "utf8")
    const guardNav = nav.slice(nav.indexOf("const PRIMARY_GUARD"), nav.indexOf("const UPGRADE_ITEM"))
    expect(guardNav).toContain("/portal/armed-guard#documents")
    expect(guardNav).toContain("/portal/intake")
    expect(guardNav).toContain("/portal/messages")
    expect(guardNav).not.toContain("/portal/license-path")
    expect(guardNav).not.toContain('href: "/portal/forms"')
  })
})
