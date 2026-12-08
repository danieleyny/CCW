import { describe, expect, it } from "vitest"
import { parseMorphSnapshot } from "@/components/armed-guard/stage/morph-snapshot"

describe("guard transition snapshot", () => {
  const valid = { at: 10000, fromStep: 1, bodyH: 340, ctaTop: 200, cardTop: 100, scrollY: 50 }
  it("accepts a recent valid snapshot", () => expect(parseMorphSnapshot(JSON.stringify(valid), 11000)).toEqual(valid))
  it("rejects expired, future, wrong-step and malformed data", () => {
    expect(parseMorphSnapshot(JSON.stringify(valid), 25000)).toBeNull()
    expect(parseMorphSnapshot(JSON.stringify(valid), 9999)).toBeNull()
    expect(parseMorphSnapshot(JSON.stringify({ ...valid, fromStep: 2 }), 11000)).toBeNull()
    expect(parseMorphSnapshot("{bad", 11000)).toBeNull()
    expect(parseMorphSnapshot(JSON.stringify({ ...valid, bodyH: -1 }), 11000)).toBeNull()
  })
})
