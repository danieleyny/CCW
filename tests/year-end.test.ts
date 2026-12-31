import { afterEach, expect, it, vi } from "vitest"
import { matchAccessCode, accessCodesEnabled } from "@/lib/access-codes"
import { campaignLabel, checkoutExpiry, mailingDue, yearEnd } from "@/lib/year-end"
import { campaignEmail, runYearEnd } from "@/lib/marketing/year-end"

const { expire, list, deliver, admin } = vi.hoisted(() => ({
  expire: vi.fn(), list: vi.fn(), deliver: vi.fn(), admin: vi.fn(),
}))
vi.mock("@/lib/stripe", () => ({ STRIPE_ENABLED: true, getStripe: () => ({ checkout: { sessions: { list, expire } } }) }))
vi.mock("@/lib/email", () => ({ EMAIL_ENABLED: true, sendEmail: deliver }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: admin }))
const context = { brand: "gln", caseId: "A" }
const apply = () => matchAccessCode(" ccw50 ", "full_concierge", context)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it("limits the public code to Dec 31 EST and the intended package and brand", () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-31T04:59:59Z"))
  expect(apply()).toBeNull()
  vi.setSystemTime(new Date("2026-12-31T05:00:00Z"))
  expect(accessCodesEnabled("gln")).toBe(true)
  expect(apply()).toMatchObject({ kind: "discount", priceCents: 50000, maxUses: 1 })
  expect(matchAccessCode("CCW50", "armed_guard", context)).toBeNull()
  expect(matchAccessCode("CCW50", "full_concierge", { ...context, brand: "fl" })).toBeNull()
  expect(matchAccessCode("CCW50", "full_concierge")).toBeNull()
  const claims = Array.from({ length: 31 }, (_, i) =>
    matchAccessCode("CCW50", "full_concierge", { ...context, caseId: String(i) })?.fingerprint)
  expect(new Set(claims).size).toBe(31)
  vi.setSystemTime(yearEnd - 1)
  expect(apply()).toBeTruthy()
  vi.setSystemTime(yearEnd)
  expect(apply()).toBeNull()
})

it("limits the mailing to the 10 AM ET trigger and renders the offer in both formats", () => {
  expect(mailingDue(Date.parse("2026-12-31T14:59:59Z"))).toBe(false)
  expect(mailingDue(Date.parse("2026-12-31T15:00:00Z"))).toBe(true)
  expect(mailingDue(Date.parse("2026-12-31T15:10:00Z"))).toBe(false)
  expect(mailingDue(Date.parse("2027-12-31T15:00:00Z"))).toBe(false)
  const message = campaignEmail("Synthetic address")
  for (const part of [message.html, message.text]) {
    for (const value of ["CCW50", "$500", "11:59 PM", "Synthetic address", "Unsubscribe", "/portal/enroll?package=full_concierge"]) {
      expect(part).toContain(value)
    }
  }
})

it("closes only late campaign sessions at midnight and never sends then", async () => {
  expect(checkoutExpiry(yearEnd - 3600000)).toBe(yearEnd / 1000)
  expect(checkoutExpiry(yearEnd - 1000)).toBeGreaterThan(yearEnd / 1000 + 1800)
  vi.useFakeTimers()
  vi.setSystemTime(yearEnd)
  vi.stubEnv("VERCEL_ENV", "production")
  vi.stubEnv("CCW50_MAILING_ADDRESS", "Synthetic")
  list.mockReturnValue([{ id: "other" }, { id: "promo", amount_total: 50000,
    metadata: { brand: "gln", package_key: "full_concierge", discount_code_label: campaignLabel } }])
  await runYearEnd()
  expect(expire).toHaveBeenCalledExactlyOnceWith("promo")
  expect(deliver).not.toHaveBeenCalled()
})

it("does nothing on previews or outside the scheduled day", async () => {
  vi.useFakeTimers()
  vi.stubEnv("CCW50_MAILING_ADDRESS", "Synthetic")
  vi.stubEnv("VERCEL_ENV", "preview")
  vi.setSystemTime(new Date("2026-12-31T15:00:00Z"))
  await runYearEnd()
  vi.stubEnv("VERCEL_ENV", "production")
  vi.setSystemTime(new Date("2027-01-01T15:00:00Z"))
  await runYearEnd()
  expect(admin).not.toHaveBeenCalled()
  expect(deliver).not.toHaveBeenCalled()
})

it("rechecks payment and suppression, and claims only one send across retries", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-31T15:00:01Z"))
  vi.stubEnv("VERCEL_ENV", "production")
  vi.stubEnv("CCW50_MAILING_ADDRESS", "Synthetic")
  vi.stubEnv("EMAIL_FROM", "Synthetic")
  const email = "sample@invalid.invalid"
  const contact = { id: "m", client_id: "c", email, suppressed_at: "", unsubscribed_at: "" }
  const records: Record<string, unknown> = {
    service_packages: [{ key: "full_concierge", price_cents: 100000, sold_by: ["gln"] }],
    marketing_contacts: [contact], clients: { profile_id: "p" }, profiles: { role: "client" },
    cases: [{ id: "k", brand: "gln", status: "active", is_demo: false }],
    payments: [{ status: "paid" }], subscribers: [], activity_log: [],
  }
  let claims = 0
  const from = (table: string) => {
    const chain = {
      data: records[table], error: null as null | { code: string },
      select: () => chain, eq: () => chain, single: () => chain, maybeSingle: () => chain,
      not: () => chain, is: () => chain, order: () => chain, in: () => chain, limit: () => chain,
      update: () => chain, insert: () => {
        if (claims++ === 0) chain.data = { id: "log" }
        else chain.error = { code: "23505" }
        return chain
      },
    }
    return chain
  }
  admin.mockReturnValue({ from, auth: { admin: { getUserById: () => ({
    data: { user: { email, email_confirmed_at: "confirmed" } },
  }) } } })
  deliver.mockResolvedValue({ id: "mock" })
  await runYearEnd()
  records.payments = []
  contact.suppressed_at = "suppressed"
  await runYearEnd()
  contact.suppressed_at = ""
  records.subscribers = [{ unsubscribed_at: "optout" }]
  await runYearEnd()
  expect(deliver).not.toHaveBeenCalled()
  records.subscribers = []
  await runYearEnd()
  await runYearEnd()
  expect(deliver).toHaveBeenCalledTimes(1)
  expect(deliver).toHaveBeenCalledWith(expect.objectContaining({ brand: "gln", to: email }))
})
