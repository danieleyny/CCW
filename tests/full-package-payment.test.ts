import { expect, it, vi } from "vitest"

vi.mock("@/lib/auth", () => ({
  requireStaff: async () => ({ profile: {} }),
  requireRole: async () => ({}),
}))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(() => { throw Error("Unexpected database access") }) }))
vi.mock("@/lib/portal", () => ({ getMyCase: vi.fn(() => { throw Error("Unexpected case lookup") }) }))

it("refuses a legacy deposit request in the admin action before invoicing", async () => {
  const { requestPayment } = await import("@/app/admin/actions")
  const result = await requestPayment({
    caseId: crypto.randomUUID(), amountCents: 50000, description: "Full Concierge",
    // @ts-expect-error An old browser tab may still submit the retired option.
    type: "deposit",
  })
  expect(result.ok).toBe(false)
})

it("rejects old deposit forms before checkout or changing a path", async () => {
  const { choosePath } = await import("@/app/portal/choose-path/actions")
  const { startCheckout } = await import("@/app/portal/enroll/actions")
  const form = new FormData()
  form.set("packageKey", "full_concierge")
  form.set("mode", "deposit")
  for (const action of [choosePath, startCheckout]) expect((await action({}, form)).error).toBeTruthy()
})
