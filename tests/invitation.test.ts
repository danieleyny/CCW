import { expect, it } from "vitest"
import {
  confirmedInvitation,
  invitationPath,
  invitationSuffix,
} from "@/lib/invitation"
it("requires a matching paid full checkout to seal", () => {
  const row = {
    status: "paid",
    package_key: "full_concierge",
    stripe_session_id: "cs_test_test",
    type: "full",
    amount_cents: 100000,
  }
  expect(confirmedInvitation(null, undefined)).toBe(false)
  expect(confirmedInvitation(row, undefined)).toBe(false)
  expect(confirmedInvitation(row, "cs_test_other")).toBe(false)
  for (const change of [
    { status: "pending" },
    { status: "refunded" },
    { type: "deposit" },
    { package_key: "armed_guard" },
    { amount_cents: 0 },
  ])
    expect(
      confirmedInvitation({ ...row, ...change }, row.stripe_session_id),
    ).toBe(false)
  expect(confirmedInvitation(row, row.stripe_session_id)).toBe(true)
})
it("preserves only the exact invitation during signup", () => {
  expect(invitationSuffix("//other.test")).toBe("")
  expect(
    new URLSearchParams(invitationSuffix(invitationPath)).get("redirect"),
  ).toBe(invitationPath)
})

it("retains paid deposit access and both history labels", async () => {
  const { hasPaidPackage } = await import("@/lib/packages")
  const filters: Record<string, string> = {}
  const db = {
    from() {
      return this
    },
    select() {
      return this
    },
    eq(k: string, v: string) {
      filters[k] = v
      return this
    },
    limit() {
      const payment = {
        type: "deposit",
        status: "paid",
        case_id: "legacy",
        package_key: "full_concierge",
      }
      return {
        data: [payment].filter((row) =>
          Object.entries(filters).every(
            ([k, v]) => row[k as keyof typeof row] === v,
          ),
        ),
      }
    },
  }
  expect(
    await hasPaidPackage(
      db as unknown as Parameters<typeof hasPaidPackage>[0],
      "legacy",
      "full_concierge",
    ),
  ).toBe(true)
  const { readFileSync } = await import("node:fs")
  expect(readFileSync("components/portal/payments-view.tsx", "utf8")).toContain(
    "t.deposit",
  )
  for (const label of ["Deposit", "Depósito"])
    expect(readFileSync("lib/i18n/messages.ts", "utf8")).toContain(
      'deposit: "' + label + '"',
    )
})
