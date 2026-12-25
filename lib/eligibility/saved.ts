/**
 * The eligibility check's answers, saved in this browser. The check writes them
 * and other pages read them, so the name and the shape live here, in one place.
 */
import type { BrandKey } from "@/config/brands"

export type Track = "resident" | "business" | "non_resident"
const TRACKS: readonly string[] = ["resident", "business", "non_resident"] satisfies Track[]

/** Each brand keeps its own answers. */
export const eligibilityKey = (brand: BrandKey) => `carry_eligibility_quiz_${brand}`

/** The track someone chose under "Where are you based?", or null if they haven't, or storage is blocked. */
export function savedTrack(brand: BrandKey): Track | null {
  try {
    const saved = JSON.parse(localStorage.getItem(eligibilityKey(brand)) ?? "null") as { answers?: { location?: { value?: string } } } | null
    const value = saved?.answers?.location?.value
    return value && TRACKS.includes(value) ? (value as Track) : null
  } catch {
    return null
  }
}
