import { describe, expect, it } from "vitest"
import { clock, dayName, isOpen, openDays } from "@/lib/consult-slots"

const at = (iso: string) => new Date(iso)

describe("the times people can book a call", () => {
  it("starts the next business day, skipping Christmas and the weekend", () => {
    const days = openDays(at("2026-12-25T10:30:00Z"), [])
    expect(days.map(({ day }) => day)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-11", "2027-01-12", "2027-01-13"])
    expect(days[0].times[0]).toBe("10:00")
    expect(days[0].times.at(-1)).toBe("17:30")
    expect(days[0].times).toHaveLength(16)
  })

  it("goes by the date in New York, not in London", () => {
    // 11 PM on Sunday in New York is already Monday in UTC.
    expect(openDays(at("2026-12-28T04:00:00Z"), [])[0].day).toBe("2026-12-28")
    expect(openDays(at("2026-12-28T05:30:00Z"), [])[0].day).toBe("2026-12-29")
  })

  it("closes on the major holidays, on the day they are observed", () => {
    const days = (now: string) => openDays(at(now), []).map(({ day }) => day)
    expect(days("2026-11-20T15:00:00Z")).not.toContain("2026-11-26")
    expect(days("2027-05-25T15:00:00Z")).not.toContain("2027-05-31")
    expect(days("2027-07-01T15:00:00Z")).not.toContain("2027-07-05")
    expect(days("2027-09-01T15:00:00Z")).not.toContain("2027-09-06")
  })

  it("does not offer a time that is taken, or one that would overlap it", () => {
    const [monday] = openDays(at("2026-12-25T10:30:00Z"), [at("2026-12-28T19:30:00Z"), at("2026-12-28T15:15:00Z")])
    expect(monday.times).not.toContain("14:30")
    expect(monday.times).toContain("14:00")
    expect(monday.times).toContain("15:00")
    // Someone's call at 10:15 takes both 10:00 and 10:30.
    expect(monday.times[0]).toBe("11:00")
  })

  it("keeps the same hours in summer", () => {
    const [day] = openDays(at("2027-07-06T15:00:00Z"), [at("2027-07-07T14:00:00Z")])
    expect(day.times[0]).toBe("10:30")
  })

  it("only accepts a time it offered", () => {
    const days = openDays(at("2026-12-25T10:30:00Z"), [])
    expect(isOpen(days, "2026-12-28T14:30")).toBe(true)
    for (const wrong of ["2026-12-27T14:30", "2026-12-28T03:00", "2026-12-28T14:40", "2026-12-28T18:00", "2030-12-28T14:30", ""]) expect(isOpen(days, wrong)).toBe(false)
  })

  it("names days and times plainly", () => {
    expect(clock("14:30")).toBe("2:30 PM")
    expect(clock("12:00")).toBe("12:00 PM")
    expect(dayName("2026-12-28")).toBe("Monday, December 28")
  })
})
