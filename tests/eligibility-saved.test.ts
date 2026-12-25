import { afterEach, expect, it, vi } from "vitest"
import { eligibilityKey, savedTrack } from "@/lib/eligibility/saved"

const store = (value: string | null) => {
  const getItem = vi.fn(() => value)
  vi.stubGlobal("localStorage", { getItem })
  return getItem
}
afterEach(() => vi.unstubAllGlobals())

it("reads the track from the same place the eligibility check saves it", () => {
  const getItem = store(JSON.stringify({ step: 2, answers: { location: { value: "non_resident" } }, done: false }))
  expect(savedTrack("gln")).toBe("non_resident")
  expect(getItem).toHaveBeenCalledWith(eligibilityKey("gln"))
  expect(eligibilityKey("gln")).not.toBe(eligibilityKey("fl"))
})

it("ignores missing, broken, unknown or blocked answers", () => {
  for (const value of [null, "{", "null", "{}", JSON.stringify({ answers: { location: { value: "mars" } } })]) {
    store(value)
    expect(savedTrack("gln")).toBeNull()
  }
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked") } })
  expect(savedTrack("gln")).toBeNull()
})
