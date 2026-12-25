import { describe, expect, it } from "vitest"
import { keyDepth, resetTeeth, signUpTeeth } from "@/lib/auth-progress"

describe("how far along the account forms are", () => {
  it("earns two teeth for each sign-up field", () => {
    const form = { name: "", email: "", passwordLength: 0 }
    expect(signUpTeeth(form)).toBe(0)
    expect(signUpTeeth({ ...form, name: "Dana" })).toBe(1)
    expect(signUpTeeth({ ...form, name: "Dana Rivera" })).toBe(2)
    expect(signUpTeeth({ ...form, email: "dana@" })).toBe(3)
    expect(signUpTeeth({ ...form, email: "dana@example.com" })).toBe(4)
    expect(signUpTeeth({ ...form, passwordLength: 3 })).toBe(5)
    expect(signUpTeeth({ ...form, passwordLength: 8 })).toBe(6)
  })

  it("slides the key in as someone signs in", () => {
    expect(keyDepth({ email: "", passwordLength: 0 })).toBe(0)
    expect(keyDepth({ email: "dana@example.com", passwordLength: 0 })).toBe(1)
    expect(keyDepth({ email: "dana@example.com", passwordLength: 1 })).toBe(2)
  })

  it("finishes the new key only when both passwords match", () => {
    expect(resetTeeth("", "")).toBe(0)
    expect(resetTeeth("longenough", "")).toBe(3)
    expect(resetTeeth("longenough", "longenoug")).toBe(4)
    expect(resetTeeth("longenough", "longenough")).toBe(6)
  })
})
