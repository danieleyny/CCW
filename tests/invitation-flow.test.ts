import { expect, it, vi } from "vitest"
import { invitationPath } from "@/lib/invitation"
import { startCheckout } from "@/app/portal/enroll/actions"
import { signUp } from "@/app/auth/actions"
import { resolveOnboardingRedirect } from "@/lib/portal/intake-gate"
import { GET } from "@/app/auth/callback/route"
import { NextRequest } from "next/server"
const mock = vi.hoisted(() => ({
  checkout: vi.fn(),
  signUp: vi.fn(),
  prior: false,
  review: false,
}))
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw Error(path)
  },
}))
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => true,
  clientIpFrom: () => "local",
}))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: async () => "gln" }))
vi.mock("@/lib/brand/origin", () => ({
  brandUrl: (_: string, path: string) => "https://example.test" + path,
}))
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({}) }))
vi.mock("@/lib/portal", () => ({
  getMyCase: async () => ({
    brand: "gln",
    id: "case",
    client_id: "client",
    application_type: "concealed_carry",
  }),
}))
vi.mock("@/lib/activity", () => ({ logActivity: vi.fn() }))
vi.mock("@/lib/onboarding", () => ({ ensureClientCaseForProfile: vi.fn() }))
vi.mock("@/lib/armed-guard/access", () => ({
  guardCaseAccess: async () => ({ guard: false }),
}))
vi.mock("@/lib/stripe", () => ({
  STRIPE_ENABLED: true,
  getStripe: () => ({ checkout: { sessions: { create: mock.checkout } } }),
}))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signUp: mock.signUp,
      exchangeCodeForSession: async () => ({ error: null }),
    },
    from(table: string) {
      return {
        select() {
          return this
        },
        eq() {
          return this
        },
        count: mock.review ? 1 : 0,
        limit() {
          return { data: mock.prior ? [{ id: "prior" }] : [] }
        },
        order() {
          return {
            data:
              table === "service_packages"
                ? [
                    {
                      key: "full_concierge",
                      price_cents: 100000,
                      sold_by: ["gln"],
                      name: "Full Concierge",
                    },
                  ]
                : [],
          }
        },
      }
    },
  }),
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from() {
      return this
    },
    select() {
      return this
    },
    eq() {
      return this
    },
    order() {
      return this
    },
    is() {
      return this
    },
    limit() {
      return this
    },
    insert() {
      return this
    },
    update() {
      return this
    },
    maybeSingle() {
      return { data: null }
    },
    single() {
      return { data: { id: "payment" } }
    },
  }),
}))
it("carries signup through immediate and email-confirmed sessions to the same payment path", async () => {
  const f = new FormData()
  for (const [k, v] of Object.entries({
    email: "example@example.test",
    fullName: "Sample Applicant",
    password: "test-password",
    redirect: invitationPath,
  }))
    f.set(k, v)
  mock.signUp
    .mockResolvedValueOnce({ data: { session: {} }, error: null })
    .mockResolvedValueOnce({ data: { session: null }, error: null })
  await expect(signUp({}, f)).rejects.toThrow(invitationPath)
  await expect(signUp({}, f)).rejects.toThrow(
    "/auth/login?redirect=" + encodeURIComponent(invitationPath),
  )
  const callback = new URL(mock.signUp.mock.calls[1][0].options.emailRedirectTo)
  callback.searchParams.set("code", "sample")
  expect(
    (await GET(new NextRequest(callback))).headers.get("location"),
  ).toEqual("https://example.test" + invitationPath)
})
it("asks for the license path once before enrollment", async () => {
  const c = {
    brand: "gln",
    id: "case",
    stage: "lead",
    application_type: null,
  } as unknown as Parameters<typeof resolveOnboardingRedirect>[1]
  expect(await resolveOnboardingRedirect("/portal/enroll", c)).toBe(
    "/portal/license-path?package=full_concierge",
  )
  expect(
    await resolveOnboardingRedirect("/portal/enroll", {
      ...c,
      application_type: "concealed_carry",
    }),
  ).toBeNull()
})
it("blocks review and duplicate payment then builds a full-price Stripe session from the catalog", async () => {
  const f = new FormData()
  f.set("packageKey", "full_concierge")
  f.set("amount", "1")
  mock.review = true
  expect((await startCheckout({}, f)).error).toContain("attorney review")
  mock.review = false
  mock.prior = true
  expect((await startCheckout({}, f)).error).toContain("already")
  expect(mock.checkout).not.toHaveBeenCalled()
  mock.prior = false
  mock.checkout.mockResolvedValueOnce({
    id: "cs_test_test",
    url: "https://checkout.example.test",
  })
  await expect(startCheckout({}, f)).rejects.toThrow(
    "https://checkout.example.test",
  )
  const session = mock.checkout.mock.calls[0][0]
  expect(session.line_items[0].price_data.unit_amount).toEqual(100000)
  expect(session.success_url).toContain(
    "enrolled=1&session_id={CHECKOUT_SESSION_ID}",
  )
})
