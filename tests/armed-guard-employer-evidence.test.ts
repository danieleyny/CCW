import { describe, expect, it } from "vitest"
import { isApplicantEmployerEvidence } from "@/lib/armed-guard/employer-evidence"

describe("employer evidence privacy", () => {
  const clientId = "client-a"
  it("shows an applicant's own supporting copy", () => {
    expect(isApplicantEmployerEvidence({ req_code: null, file_path: "clients/client-a/file.pdf" }, clientId)).toBe(true)
  })
  it("does not show sponsor packets, another client's file, or absent files", () => {
    expect(isApplicantEmployerEvidence({ req_code: "SPN-01", file_path: "clients/client-a/file.pdf" }, clientId)).toBe(false)
    expect(isApplicantEmployerEvidence({ req_code: null, file_path: "sponsors/example/file.pdf" }, clientId)).toBe(false)
    expect(isApplicantEmployerEvidence({ req_code: null, file_path: "clients/client-ab/file.pdf" }, clientId)).toBe(false)
    expect(isApplicantEmployerEvidence({ req_code: null, file_path: null }, clientId)).toBe(false)
  })
})
