import { describe, expect, it } from "vitest"
import { actionFor } from "@/lib/requirements/actions"

describe("armed guard training guidance", () => {
  it("links all guard-training cards to the current DOS training page", () => {
    for (const code of ["GRD-02", "GRD-03", "GRD-04", "FRM-01"]) {
      const action = actionFor(code)
      expect(action?.mode).toBe("obtain")
      if (action?.mode !== "obtain") throw new Error(`${code} is not an obtain action`)
      expect(action.sourceUrl).toBe("https://dos.ny.gov/security-guard-training-requirements")
    }
  })
  it("does not tell an applicant to enroll or handle firearms before checking prerequisites", () => {
    const action = actionFor("FRM-01")
    if (action?.mode !== "obtain") throw new Error("FRM-01 is not an obtain action")
    expect(action.help).toMatch(/before enrolling or handling a firearm/i)
    expect(action.steps?.[0]).toMatch(/confirm your eligibility/i)
  })
})
