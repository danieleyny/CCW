/**
 * ACCESS CODES · Phase 1 — the matcher. Timing-safe, package-scoped, and NEVER an
 * oracle: a valid-but-wrong-package code and an unknown code return the identical
 * null. Off entirely when ACCESS_CODES is unset.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { matchAccessCode, normaliseAccessCode, accessCodesEnabled } from "@/lib/access-codes"

const CODES =
  "GLNYC-DEMO-AAAA-BBBB:full_concierge:comp:demo,GLNYC-COMP-CCCC-DDDD:*:comp:comp"

describe("access codes", () => {
  beforeEach(() => {
    process.env.ACCESS_CODES = CODES
  })
  afterEach(() => {
    delete process.env.ACCESS_CODES
    delete process.env.DISCOUNT_CODES
    delete process.env.DISCOUNT_CODES_EXTRA
    delete process.env.GUARD_DISCOUNT_CODES
    delete process.env.GUARD_DISCOUNT_CODES_EXTRA
    delete process.env.GUARD_FULL_DISCOUNT_CODE
    delete process.env.GUARD_FULL_DISCOUNT_CODE_EXTRA
    delete process.env.GUARD_FULL_DISCOUNT_CODES
    delete process.env.GUARD_QA_CHECKOUT_CODE
    delete process.env.ARMED_GUARD_TEST_ONLY
    delete process.env.CONCIERGE_FULL_WAIVER_CODE
  })

  it("is enabled only when configured", () => {
    expect(accessCodesEnabled()).toBe(true)
    delete process.env.ACCESS_CODES
    expect(accessCodesEnabled()).toBe(false)
  })

  it("normalises input (trim, uppercase, strip spaces, cap)", () => {
    expect(normaliseAccessCode("  glnyc-demo-aaaa-bbbb ")).toBe("GLNYC-DEMO-AAAA-BBBB")
    expect(normaliseAccessCode("a".repeat(200)).length).toBe(64)
  })

  it("matches a valid code for its package (case-insensitive) with a clean label", () => {
    const m = matchAccessCode("glnyc-demo-aaaa-bbbb", "full_concierge")
    expect(m?.flavor).toBe("demo")
    expect(m?.label).toBe("DEMO")
    expect(m?.packageKey).toBe("full_concierge")
  })

  it("a '*' code unlocks either package", () => {
    expect(matchAccessCode("GLNYC-COMP-CCCC-DDDD", "self_guided")?.flavor).toBe("comp")
    expect(matchAccessCode("GLNYC-COMP-CCCC-DDDD", "full_concierge")?.label).toBe("COMP")
  })

  it("NO ORACLE — wrong package and unknown both return null", () => {
    // The demo code is concierge-only; asking for self_guided must look identical
    // to an unknown code.
    expect(matchAccessCode("GLNYC-DEMO-AAAA-BBBB", "self_guided")).toBeNull()
    expect(matchAccessCode("GLNYC-NOPE-0000-0000", "full_concierge")).toBeNull()
    expect(matchAccessCode("", "full_concierge")).toBeNull()
  })

  it("returns null for everything when unset", () => {
    delete process.env.ACCESS_CODES
    expect(matchAccessCode("GLNYC-DEMO-AAAA-BBBB", "full_concierge")).toBeNull()
  })

  it("merges additive personalized discounts without replacing existing codes", () => {
    process.env.DISCOUNT_CODES = "GLNYC-EXISTING-AAAA-BBBB:full_concierge:90000:1"
    process.env.DISCOUNT_CODES_EXTRA = "GLNYC-AVA-CCCC-DDDD:full_concierge:75000:1"

    expect(matchAccessCode("GLNYC-EXISTING-AAAA-BBBB", "full_concierge")?.priceCents).toBe(90000)
    const ava = matchAccessCode("GLNYC-AVA-CCCC-DDDD", "full_concierge")
    expect(ava?.priceCents).toBe(75000)
    expect(ava?.maxUses).toBe(1)
    expect(matchAccessCode("GLNYC-AVA-CCCC-DDDD", "self_guided")).toBeNull()
  })

  it("adds a one-use guard test code without replacing existing discounts", () => {
    process.env.GUARD_DISCOUNT_CODES = "OLD-GUARD:armed_guard:50:1"
    process.env.GUARD_DISCOUNT_CODES_EXTRA = "NEW-GUARD:armed_guard:50:1"
    expect(matchAccessCode("OLD-GUARD", "armed_guard")).toMatchObject({ priceCents: 50, maxUses: 1 })
    expect(matchAccessCode("NEW-GUARD", "armed_guard")).toMatchObject({ priceCents: 50, maxUses: 1 })
    expect(matchAccessCode("NEW-GUARD", "full_concierge")).toBeNull()
  })

  it("scopes the one-use concierge waiver without changing existing codes", () => {
    process.env.CONCIERGE_FULL_WAIVER_CODE = "CONCIERGE-EXAMPLE-1234"
    expect(matchAccessCode("CONCIERGE-EXAMPLE-1234", "full_concierge")).toMatchObject({ kind: "comp", flavor: "comp", maxUses: 1 })
    expect(matchAccessCode("CONCIERGE-EXAMPLE-1234", "self_guided")).toBeNull()
    expect(matchAccessCode("CONCIERGE-EXAMPLE-1234", "armed_guard")).toBeNull()
    expect(matchAccessCode("GLNYC-DEMO-AAAA-BBBB", "full_concierge")?.flavor).toBe("demo")
  })

  it("keeps an existing full guard waiver while adding another one-use waiver", () => {
    process.env.GUARD_FULL_DISCOUNT_CODE = "GUARD-OLD"
    process.env.GUARD_FULL_DISCOUNT_CODE_EXTRA = "GUARD-NEW"
    process.env.GUARD_FULL_DISCOUNT_CODES = "GUARD-THIRD,GUARD-FOURTH"
    expect(matchAccessCode("GUARD-OLD", "armed_guard")).toMatchObject({ priceCents: 0, maxUses: 1 })
    expect(matchAccessCode("GUARD-NEW", "armed_guard")).toMatchObject({ priceCents: 0, maxUses: 1 })
    expect(matchAccessCode("GUARD-THIRD", "armed_guard")).toMatchObject({ priceCents: 0, maxUses: 1 })
    expect(matchAccessCode("GUARD-FOURTH", "armed_guard")).toMatchObject({ priceCents: 0, maxUses: 1 })
    expect(matchAccessCode("GUARD-THIRD", "full_concierge")).toBeNull()
    expect(matchAccessCode("GUARD-NEW", "full_concierge")).toBeNull()
  })

  it("permits the dedicated 50-cent QA code only while guard checkout is in test mode", () => {
    process.env.GUARD_QA_CHECKOUT_CODE = "QA-ONLY-CODE"
    process.env.ARMED_GUARD_TEST_ONLY = "true"
    expect(matchAccessCode("QA-ONLY-CODE", "armed_guard")).toMatchObject({ priceCents: 50, maxUses: 1, flavor: "demo" })
    expect(matchAccessCode("QA-ONLY-CODE", "full_concierge")).toBeNull()
    process.env.ARMED_GUARD_TEST_ONLY = "false"
    expect(matchAccessCode("QA-ONLY-CODE", "armed_guard")).toBeNull()
  })
})
