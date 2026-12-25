import { CALL_HOURS } from "@/config/call-hours"
import { newYorkTime } from "@/lib/consult-time"

/** A day people can book, "2026-12-28", and its open times, "14:30". */
export type OpenDay = { day: string; times: string[] }

const DAY = 86_400_000
const key = (utc: number) => new Date(utc).toISOString().slice(0, 10)

/** Today's date in New York. */
const today = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(now)

/** The major US public holidays, on the weekday they are observed. */
function holidays(year: number) {
  const nth = (month: number, weekday: number, count: number) => {
    const first = Date.UTC(year, month, 1)
    const offset = (weekday - new Date(first).getUTCDay() + 7) % 7
    return first + (offset + (count - 1) * 7) * DAY
  }
  const observed = (month: number, date: number) => {
    const at = Date.UTC(year, month, date)
    const weekday = new Date(at).getUTCDay()
    return at + (weekday === 0 ? DAY : weekday === 6 ? -DAY : 0)
  }
  const memorial = nth(5, 1, 1) - 7 * DAY
  return [observed(0, 1), memorial, observed(6, 4), nth(8, 1, 1), nth(10, 4, 4), observed(11, 25)].map(key)
}

/** Every start time in a day, "10:00" to "17:30". */
const starts = Array.from({ length: Math.floor(((CALL_HOURS.closes - CALL_HOURS.opens) * 60 - CALL_HOURS.length) / CALL_HOURS.every) + 1 }, (_, i) => {
  const minutes = CALL_HOURS.opens * 60 + i * CALL_HOURS.every
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
})

/**
 * The days and times people can still book, from the next open day on. `booked`
 * is every call already on the calendar.
 */
export function openDays(now: Date, booked: Date[]): OpenDay[] {
  const taken = booked.map((call) => call.getTime())
  const free = (at: number) => !taken.some((call) => Math.abs(call - at) < CALL_HOURS.every * 60_000)
  const days: OpenDay[] = []
  let at = Date.parse(`${today(now)}T00:00Z`)
  for (let looked = 0, seen = 0; seen < CALL_HOURS.daysAhead && looked < 60; looked++) {
    at += DAY
    const day = key(at)
    const year = Number(day.slice(0, 4))
    // New Year's Day can be observed on the last day of the year before.
    if (!CALL_HOURS.days.includes(new Date(at).getUTCDay()) || CALL_HOURS.closed.includes(day) || [...holidays(year), ...holidays(year + 1)].includes(day)) continue
    seen++
    const times = starts.filter((time) => free(newYorkTime(`${day}T${time}`)!.getTime()))
    if (times.length) days.push({ day, times })
  }
  return days
}

/** The furthest moment anyone can book, for looking up what is taken. */
export const lookAhead = (now: Date) => new Date(now.getTime() + 61 * DAY)

export const isOpen = (days: OpenDay[], local: string) => days.some(({ day, times }) => times.some((time) => `${day}T${time}` === local))

/** "2:30 PM" */
export function clock(time: string) {
  const [hour, minute] = time.split(":").map(Number)
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`
}

/** "Monday, December 28", or parts of it. */
export const dayName = (day: string, options: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric" }) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(Date.parse(`${day}T12:00Z`))
