import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { formatLegalAddress, updateResidenceStreet, type WizardAnswers } from "@/lib/intake/answers"

describe("residence history home-address suggestion", () => {
  const home: WizardAnswers = {
    legalStreet: "215 West 101st Street",
    legalApt: "7G",
    legalCity: "New York",
    legalState: "NY",
    legalZip: "10025",
  }

  it("fills separate fields from the saved address, preserving the history dates", () => {
    const row = { fromMonth: "2010-12", toMonth: "", address: "", apt: "", city: "", state: "", zip: "" }
    const result = updateResidenceStreet(row, formatLegalAddress(home), home)
    expect(result).toEqual({
      fromMonth: "2010-12", toMonth: "", address: "215 West 101st Street",
      apt: "7G", city: "New York", state: "NY", zip: "10025",
    })
    expect(row.address).toBe("")
  })

  it("preserves manually entered fields when the street is not the saved suggestion", () => {
    const row = { address: "Old Street", apt: "3", city: "Queens", state: "NY", zip: "11101", country: "" }
    expect(updateResidenceStreet(row, "123 Main St, Floor 2", home)).toEqual({ ...row, address: "123 Main St, Floor 2" })
  })

  it("does not invent a missing state or guess fields from a partial suggestion", () => {
    const incomplete = { ...home, legalState: undefined, legalZip: undefined }
    const result = updateResidenceStreet({}, formatLegalAddress(incomplete), incomplete)
    expect(result).toMatchObject({ address: home.legalStreet, apt: "7G", city: "New York", state: "", zip: "" })
  })

  it("does not treat a city-only suggestion as a street address", () => {
    const incomplete = { legalCity: "New York", legalZip: "10025" }
    expect(updateResidenceStreet({ city: "Existing city" }, formatLegalAddress(incomplete), incomplete)).toEqual({
      address: "New York, 10025", city: "Existing city",
    })
  })

  it("wires both the native suggestion and home-address button to the same structured update", () => {
    const source = readFileSync("components/portal/intake/intake-wizard.tsx", "utf8")
    expect(source).toContain('list={a.legalStreet?.trim() ? "known-addresses" : undefined}')
    expect(source).toContain("updateResidenceStreet(c[i], e.target.value, a)")
    expect(source).toContain("updateResidenceStreet(c[0], v, a)")
  })
})
