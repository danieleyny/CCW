const NEW_YORK = "America/New_York"

/** The New York wall clock at a moment, as if it were UTC. */
function wallClock(at: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: NEW_YORK, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(at)
      .map((part) => [part.type, Number(part.value)])
  )
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
}

/**
 * A form's date and time ("2026-12-28T15:00") carries no time zone, and the
 * database reads that as UTC. This reads it as New York time, summer or winter.
 * Returns null for anything that is not a real date and time.
 */
export function newYorkTime(local: string): Date | null {
  const match = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!match) return null
  const [year, month, day, hour, minute] = match.slice(1).map(Number)
  const wanted = Date.UTC(year, month - 1, day, hour, minute)
  if (new Date(wanted).toISOString().slice(0, 16) !== local.slice(0, 16)) return null
  // Step from UTC by the offset in force; a second pass settles the days the clocks change.
  let at = wanted
  for (let pass = 0; pass < 2; pass++) at += wanted - wallClock(at)
  return new Date(at)
}
