import { describe, expect, it } from "vitest"
import { formatDateTime } from "@/lib/format"
import { newYorkTime } from "@/lib/consult-time"

describe("consultation times are New York times", () => {
  it.each([
    ["2026-12-28T15:00", "2026-12-28T20:00:00.000Z"],
    ["2026-07-01T15:00", "2026-07-01T19:00:00.000Z"],
    ["2027-03-15T09:30", "2027-03-15T13:30:00.000Z"],
    ["2026-11-02T09:30", "2026-11-02T14:30:00.000Z"],
  ])("%s", (local, utc) => expect(newYorkTime(local)?.toISOString()).toBe(utc))

  it("shows staff the time the person picked", () => {
    expect(formatDateTime(newYorkTime("2026-12-28T15:00"))).toContain("3:00")
  })

  it.each(["", "tomorrow", "2026-02-31T10:00", "2026-13-01T10:00", "2026-12-28T25:00"])("turns away '%s'", (value) => expect(newYorkTime(value)).toBeNull())
})
