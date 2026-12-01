import { describe, expect, it } from "vitest"
import { factDef } from "@/lib/facts/registry"
import { safeguardStepIssues, wizardAnswersSchema } from "@/lib/intake/schema"
import { questionnaireFor } from "@/lib/requirements/questionnaires"
import {
  SAFEGUARD_NY_RESIDENCY_ERROR,
  isNewYorkState,
  safeguardResidencyIssue,
} from "@/lib/safeguard/residency"

describe("safeguard New York residency rule", () => {
  it("accepts New York spellings and rejects every other or missing state", () => {
    expect(isNewYorkState("NY")).toBe(true)
    expect(isNewYorkState("New York")).toBe(true)
    expect(isNewYorkState("N.Y.")).toBe(true)
    expect(isNewYorkState("NJ")).toBe(false)
    expect(safeguardResidencyIssue(undefined)).toBe(SAFEGUARD_NY_RESIDENCY_ERROR)
  })

  it("rejects an out-of-state value at the intake server boundary", () => {
    expect(wizardAnswersSchema.safeParse({ safeguardState: "NY" }).success).toBe(true)
    expect(wizardAnswersSchema.safeParse({ safeguardState: "NJ" }).success).toBe(false)
  })

  it("blocks a started safeguard nomination until NY residency is confirmed", () => {
    const base = { safeguardName: "Dana Ruiz" }
    expect(safeguardStepIssues(base)).toContain(SAFEGUARD_NY_RESIDENCY_ERROR)
    expect(safeguardStepIssues({ ...base, safeguardState: "NY" })).not.toContain(
      SAFEGUARD_NY_RESIDENCY_ERROR
    )
  })

  it("exposes only NY in both the details registry and the safeguard questionnaire", () => {
    expect(factDef("safeguard.state")?.options).toEqual(["NY"])
    const field = questionnaireFor("safeguard-acknowledgement")?.fields?.find(
      (candidate) => candidate.name === "safeguardState"
    )
    expect(field).toMatchObject({
      required: true,
      fact: "safeguard.state",
      options: [{ value: "NY", label: "New York (NY)" }],
    })
  })
})
