import { describe, expect, it } from "vitest"
import { hasPhoneDigits } from "@/lib/eligibility/phone"

describe("phone on the eligibility check", () => {
  it.each(["(212) 555-0100", "2125550100", "+1 212 555 0100", "+972 50 555 0100"])("takes %s", (phone) => expect(hasPhoneDigits(phone)).toBe(true))
  it.each(["", "555 0100", "call me", "12345678901234567"])("turns away '%s'", (phone) => expect(hasPhoneDigits(phone)).toBe(false))
})
