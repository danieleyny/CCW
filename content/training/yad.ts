/**
 * YAD Tactical Academy: the one source for classes, prices and locations.
 * The page, the server route, the emails and the staff list all read this file.
 *
 * Source: YAD's course page and registration forms, checked December 22, 2026.
 * YAD sets these prices. Clients book with YAD and pay YAD directly.
 */

/**
 * Release switch. On: anyone can open the page and send a request, and the client
 * gets a confirmation email. Set it to false to put the page back behind the
 * preview PIN: not indexed, every request stored as a test, team-only email.
 */
export const YAD_LIVE: boolean = true

export const YAD_PARTNER = "yad"
export const YAD_NAME = "YAD Tactical Academy"
export const YAD_EMAIL = "Train@YADtactical.com"
export const YAD_CONSENT = "Share this with YAD so they can contact me about my class."

export const YAD_PLACES = ["nyc", "nj", "both"] as const
/** "in"/"out" for a single state; "nyc"/"nj"/"out" when they want both. */
export const YAD_LIVES = ["in", "out", "nyc", "nj"] as const
export const YAD_NEEDS = ["first", "renew", "unsure"] as const
export const YAD_GROUPS = ["1", "2", "3-4", "5+"] as const
export const YAD_LOCATIONS = ["fidi", "midwood", "longbranch", "yours"] as const
export const YAD_STATES = ["NY", "NJ", "CT", "PA"] as const

export type YadPlace = (typeof YAD_PLACES)[number]
export type YadLives = (typeof YAD_LIVES)[number]
export type YadNeed = (typeof YAD_NEEDS)[number]
export type YadGroup = (typeof YAD_GROUPS)[number]
export type YadLocation = (typeof YAD_LOCATIONS)[number]

/** The location a link asks for with ?train=, if we offer it. */
export const yadLocationFrom = (asked: unknown): YadLocation | null =>
  YAD_LOCATIONS.find((value) => value === asked && YAD_LOCATION[value].enabled) ?? null

export type YadClassKey =
  | "nyc_first_resident"
  | "nyc_first_nonresident"
  | "nyc_renewal"
  | "nj_first_resident"
  | "nj_first_nonresident"
  | "nj_renewal"
  | "dual_state"
  | "dual_renewal"
  | "not_sure"

/** What staff see. The visitor never sees YAD's resident / non-resident names. */
export const YAD_CLASS_LABEL: Record<YadClassKey, string> = {
  nyc_first_resident: "NYC carry class, resident",
  nyc_first_nonresident: "NYC carry class, non-resident",
  nyc_renewal: "NYC renewal",
  nj_first_resident: "New Jersey carry class, resident",
  nj_first_nonresident: "New Jersey carry class, non-resident",
  nj_renewal: "New Jersey renewal",
  dual_state: "NYC and New Jersey combined class",
  dual_renewal: "Two renewals: NYC and New Jersey",
  not_sure: "Not sure, needs a call",
}

/** Class price for each person, in cents: one person, two, three or four. */
const FIRST_CLASS_CENTS: Record<YadPlace, readonly [number, number, number]> = {
  nyc: [59900, 49900, 44900],
  nj: [34900, 29900, 24900],
  both: [69900, 64900, 59900],
}
const RENEWAL_CENTS = 24900

export const YAD_GROUP_LABEL: Record<YadGroup, string> = {
  "1": "Just me",
  "2": "Two of us",
  "3-4": "Three or four",
  "5+": "Five or more",
}

/** Turn a location off here and it leaves the page and is refused by the server. */
export const YAD_LOCATION: Record<
  YadLocation,
  { name: string; detail: string; enabled: boolean }
> = {
  fidi: { name: "Manhattan", detail: "Financial District", enabled: true },
  midwood: { name: "Brooklyn", detail: "Midwood", enabled: true },
  longbranch: { name: "New Jersey", detail: "Long Branch", enabled: true },
  yours: { name: "My home or office", detail: "YAD comes to you", enabled: true },
}

export function yadLivesOptions(place: YadPlace): readonly YadLives[] {
  return place === "both" ? ["nyc", "nj", "out"] : ["in", "out"]
}

/** Price for one person, or null when YAD quotes it or no class is chosen. */
export function yadPriceCents(
  place: YadPlace,
  need: YadNeed,
  group: YadGroup | null
): number | null {
  if (need === "unsure") return null
  if (need === "renew") return RENEWAL_CENTS
  if (!group || group === "5+") return null
  return FIRST_CLASS_CENTS[place][group === "1" ? 0 : group === "2" ? 1 : 2]
}

export interface YadChoice {
  place: YadPlace
  lives: YadLives
  need: YadNeed
  group: YadGroup | null
}

export function yadClassKey({ place, lives, need }: YadChoice): YadClassKey {
  if (need === "unsure") return "not_sure"
  if (place === "both") return need === "first" ? "dual_state" : "dual_renewal"
  if (need === "renew") return `${place}_renewal`
  return `${place}_first_${lives === "in" ? "resident" : "nonresident"}`
}

/** Null when the answers fit together; otherwise why they do not. */
export function yadChoiceProblem(choice: YadChoice): string | null {
  if (!yadLivesOptions(choice.place).includes(choice.lives)) return "lives"
  if (choice.need === "first" && !choice.group) return "group"
  if (choice.need !== "first" && choice.group) return "group"
  return null
}

const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`

/** "$449 each", "$249 for each state", "YAD will quote", or "No class chosen". */
export function yadPriceLabel(
  classKey: YadClassKey,
  group: YadGroup | null,
  cents: number | null
): string {
  if (classKey === "not_sure") return "No class chosen"
  if (cents === null) return "YAD will quote"
  if (classKey === "dual_renewal") return `${dollars(cents)} for each state`
  return group && group !== "1" ? `${dollars(cents)} each` : dollars(cents)
}

/** The class as the client knows it, for the form summary and their email. */
export function yadClientClassLabel(place: YadPlace, need: YadNeed): string {
  if (need === "unsure") return "We’ll help you choose"
  const where = { nyc: "NYC", nj: "New Jersey", both: "NYC and NJ" }[place]
  return `${where} ${need === "renew" ? "renewal" : "carry class"}`
}
