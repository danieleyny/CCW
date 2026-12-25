/**
 * The free checklist: what someone gathers before they file, in plain words and
 * grouped by what they have to do. The rules decide which items apply; this file
 * only names and groups them. Used by the page and by the email of the list.
 */
import type { Track } from "@/lib/eligibility/saved"
import { requirementApplies } from "@/lib/requirements/generate"
import type { RegistryItem } from "@/lib/requirements/preview"

export type You = { track: Track; adults: boolean }

export type ChecklistItem = {
  code: string
  name: string
  hint?: string
  /** Its place in the case. Items we have no picture for have none. */
  slot?: string
  /** The rule that asks for it, and where to read it. */
  rule: string | null
  source: string | null
}
export type ChecklistGroup = { title: string; items: ChecklistItem[] }

type Named = { code: string; name: string; hint?: string; slot: string; only?: "adults" | "alone" | "outside" }

const GROUPS: { title: string; items: Named[] }[] = [
  {
    title: "Already at home",
    items: [
      { code: "IDN-01", name: "Photo ID", hint: "Driver’s license, state ID or passport", slot: "id" },
      { code: "SSN-01", name: "Social Security card", slot: "ssn" },
      { code: "IDN-03", name: "Proof of citizenship or status", hint: "Such as a passport or green card", slot: "pass" },
      { code: "IDN-02", name: "Proof of your birth date", hint: "Such as a birth certificate", slot: "birth" },
      { code: "RES-01", name: "Proof of your home address", hint: "Such as a lease or utility bill", slot: "addr" },
      { code: "SPC-01", name: "Your county carry license", hint: "Front and back", slot: "county", only: "outside" },
    ],
  },
  {
    title: "Get these made",
    items: [
      { code: "PHO-01", name: "A recent photo of you", slot: "photo" },
      { code: "DMV-01", name: "Lifetime driving record", hint: "From each state you lived in, last 5 years", slot: "drive" },
      { code: "TRN-01", name: "18-hour training certificate", hint: "Good for 6 months, so time it well", slot: "cert" },
    ],
  },
  {
    title: "Forms to sign",
    items: [
      { code: "REL-01", name: "Release form", hint: "Needs a notary", slot: "f0" },
      { code: "AFF-02", name: "Penal Law affirmation", slot: "f1" },
      { code: "AFF-01", name: "Affirmation of understanding", slot: "f2" },
      { code: "FAM-01", name: "Rules and law affidavit", slot: "f3" },
      { code: "LON-01", name: "Letter of necessity", slot: "f4" },
      { code: "COH-02", name: "Statement that you live alone", slot: "f5", only: "alone" },
      { code: "COH-01", name: "Affidavit from each adult at home", hint: "One for everyone 18 or older", slot: "f5", only: "adults" },
      { code: "OOS-02", name: "List of your other gun licenses", slot: "held", only: "outside" },
    ],
  },
  {
    title: "People to ask",
    items: [
      { code: "REF-01", name: "Four character references", hint: "At least two who aren’t family", slot: "ref" },
      { code: "SFG-01", name: "Someone to safeguard your gun", hint: "They sign a form in front of a witness", slot: "safe" },
      { code: "SGI-01", name: "That person’s photo ID", slot: "id2" },
    ],
  },
  {
    title: "The day you file",
    items: [
      { code: "FEE-01", name: "City and fingerprint fees", hint: "You pay these directly, not to us", slot: "coin" },
      { code: "DSC-01", name: "Your disclosure answers", hint: "Complete and true, every one", slot: "q" },
    ],
  },
]

const KNOWN = new Set(GROUPS.flatMap((group) => group.items.map((item) => item.code)))
/** Applies to everyone, but nothing to gather. The page explains these in words. */
const IN_WORDS = new Set(["ELG-01", "ELG-02", "ELG-03", "FMT-01", "CON-01", "SOC-01"])

const asked = (item: Named, you: You) => (item.only === "adults" ? you.adults : item.only === "alone" ? !you.adults : item.only === "outside" ? you.track === "non_resident" : true)

/** The list for this person. Anything the rules add that we haven't named yet still shows, under its official title. */
export function checklistFor(registry: RegistryItem[], you: You): ChecklistGroup[] {
  const outside = you.track === "non_resident"
  const answers = { isCarry: true, hasCohabitants: you.adults, isSpecialCarry: outside }
  const rules = new Map(
    registry
      .filter((rule) => rule.jurisdiction === (outside ? "special_carry" : "nyc") && requirementApplies(rule.triggerCond, answers))
      .map((rule) => [rule.reqCode, rule])
  )
  // If the rules can't be read, show our own list rather than a stub of one.
  const live = rules.has("IDN-01")
  const groups = GROUPS.map(({ title, items }) => ({
    title,
    items: items
      .filter((item) => (live ? rules.has(item.code) : asked(item, you)))
      .map(({ code, name, hint, slot }) => ({ code, name, hint, slot, rule: rules.get(code)?.authority ?? null, source: rules.get(code)?.sourceUrl ?? null })),
  }))
  const others = live ? [...rules.values()].filter((rule) => !KNOWN.has(rule.reqCode) && !IN_WORDS.has(rule.reqCode)) : []
  if (others.length) groups.push({ title: "Also needed", items: others.map((rule) => ({ code: rule.reqCode, name: rule.title, hint: undefined, slot: "", rule: rule.authority, source: rule.sourceUrl })) })
  return groups.filter((group) => group.items.length)
}

export const itemsIn = (groups: ChecklistGroup[]) => groups.flatMap((group) => group.items)

/** Records only some people need. */
export const ONLY_IF = [
  "You were ever arrested or given a summons: a Certificate of Disposition for each one, even if it was dismissed or sealed.",
  "You ever had an order of protection: a copy, and a short written explanation.",
  "There was ever a domestic incident report: a short written explanation.",
  "You were convicted of a felony or serious offense: a Certificate of Relief from Disabilities.",
  "You have had a green card for less than 7 years: a Certificate of Good Conduct.",
  "You served in the military: your discharge papers.",
  "You changed your name: proof of the change.",
  "You live outside New York State: a background form for each place you lived in the last 5 years.",
  "You are a retired officer: your “Good Guy” letter, property receipt and certificate of service.",
]
