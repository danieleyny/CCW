/**
 * Intake wizard answer model + the deterministic mapping into the requirements
 * generator's answer shape. This is the "minimum truthful answer set" the
 * architecture's Section 04 describes; it drives both eligibility gating and
 * conditional requirement/disclosure generation.
 */
import type { IntakeAnswers as GeneratorAnswers } from "@/lib/requirements/generate"
import {
  applicationTypeFromLegacy,
  applicationTypeToGeneratorAnswers,
  type ApplicationType,
} from "@/lib/application-types"

export interface CohabitantEntry {
  name: string
  relationship?: string
  /** Used only for secure affidavit outreach; never printed on the NYPD form. */
  email?: string
}
export interface ArrestEntry {
  occurredOn?: string
  jurisdiction?: string
  disposition?: string
  narrative?: string
}
export interface OopEntry {
  occurredOn?: string
  jurisdiction?: string
  narrative?: string
}
export interface DomesticEntry {
  occurredOn?: string
  narrative?: string
}
export interface QuestionAnswer {
  no: number
  yes: boolean
  narrative?: string
}
export interface ReferenceEntry {
  name: string
  email?: string
}
export interface SocialAccount {
  platform: string
  handle: string
}

/** Q29 — one row of the five-year residence history. */
export interface AddressHistoryEntry {
  fromMonth?: string // YYYY-MM or full YYYY-MM-DD
  toMonth?: string // YYYY-MM / YYYY-MM-DD, or blank for "present"
  address?: string // street line; the worksheet derives building/street via splitStreet
  // The portal's residence table is eight columns — these give it the four the single
  // `address` line couldn't.
  apt?: string
  city?: string
  state?: string
  zip?: string
  // The portal makes Country REQUIRED on every residence row (it stays OPTIONAL on
  // employment rows — keep that asymmetry). Defaults to United States; the UI only
  // surfaces the field for a non-US address so the common case stays one click shorter.
  country?: string
}
/** Q29 — one row of the five-year employment history. */
export interface EmploymentHistoryEntry {
  fromMonth?: string
  toMonth?: string
  employerName?: string // business name
  employerAddress?: string // business STREET line; worksheet derives building/street via splitStreet
  // The portal requires a full structured address (Building No., Street, City, State,
  // Zip) for every past employer — these give it the city/state/zip the single street
  // line couldn't (mirrors AddressHistoryEntry; Country stays optional on this table).
  city?: string
  state?: string
  zip?: string
  /** @deprecated legacy combined "name + address"; coalesced into employerName on read. */
  employer?: string
  occupation?: string
  /** UI-only: this row was auto-seeded from the employer facts (never persisted). */
  _seeded?: boolean
}
/** One handgun / long-gun the applicant already owns (portal "Do you currently own…"). */
export interface FirearmEntry {
  // TODO(portal): the portal's "Make" is a constrained lookup against NYPD's
  // manufacturer table, not free text — swap this for a select against that list.
  make?: string
  model?: string
  caliber?: string
  serial?: string
  /** Portal firearm modal: "Is this firearm licensed?" (Yes/No, required). */
  licensed?: "Yes" | "No"
  /** Conditional — collected/rendered only when licensed === "Yes". */
  licenseNumber?: string
}
/** One other firearms licence/permit held (the portal table behind "other licences"). */
export interface OtherLicenseEntry {
  number?: string
  agency?: string // issuing agency or authority
  stateCounty?: string // state and county of issuance
  issuedOn?: string
  expiresOn?: string
}

/** Platforms offered in the social-media disclosure dropdown. */
export const SOCIAL_PLATFORMS = [
  "Instagram",
  "Facebook",
  "X (Twitter)",
  "TikTok",
  "YouTube",
  "LinkedIn",
  "Snapchat",
  "Reddit",
  "Other",
] as const

export interface WizardAnswers {
  // Step 1 — eligibility pre-screen (hard gate)
  dob?: string
  residence?: "nyc" | "non_resident"
  /** Canonical case category, copied into the resumable session for a readable audit trail. */
  applicationType?: ApplicationType
  /** Legacy intake compatibility. `premises` means Premise Business. */
  licenseType?: "carry" | "premises" | "premise_residence"
  /** Intended use in NYC — routes Special Carry vs Special Carry Guard by INTENT, never
   *  by who referred the applicant (see lib/requirements/carry-intent). */
  nycCarryIntent?: "personal" | "armed_assignment"
  borough?: string
  prohibitorFelony?: boolean
  prohibitorMentalHealth?: boolean
  prohibitorActiveOop?: boolean
  prohibitorUnlawfulDrug?: boolean
  // Step 2 — identity & residence
  photoIdType?: string
  citizenship?: "citizen" | "lpr"
  lprUnder7yr?: boolean
  residenceProof?: string
  // Step 2 — full Section-A identity (Phase 2 field coverage, PD 643-041 §1–4)
  middleInitial?: string
  aliasName?: string // maiden name / alias (form field 1 + Q28)
  legalStreet?: string
  legalApt?: string
  legalCity?: string
  legalState?: string // default "NY"
  legalZip?: string
  alienRegistrationNumber?: string // non-citizens only
  placeOfBirth?: string // "City, State, Country"
  heightInches?: number
  weightLbs?: number
  sex?: string
  hairColor?: string
  eyeColor?: string
  // Employment / business the licence is for (form fields 5–8)
  businessName?: string
  businessType?: string
  businessStreet?: string
  businessCity?: string
  businessState?: string
  businessZip?: string
  businessPhone?: string
  occupation?: string
  // Out-of-city licence (Special Carry — form field 9)
  outOfCityLicenseNumber?: string
  // Sponsored armed-guard (Carry Guard) — shown only for a sponsored case.
  // The track is DERIVED from these + residence by resolveArmedTrack().
  homeCountyPistolLicense?: "yes" | "no" | "unsure" // Q1 (NY outside NYC only)
  nycAssignment?: boolean // Q2 — ISS post located in NYC (the §400.00(3) employment hook)
  otherPistolLicense?: boolean // Q3 — holds any other pistol licence/permit, any state
  guardEmployerName?: string
  guardEmployerSupport?: "yes" | "no" | "unsure"
  guardContactName?: string
  guardContactRole?: string
  guardContactEmail?: string
  guardContactPhone?: string
  guardContactPermission?: "yes" | "no" | "unsure"
  /** Applicant-provided, unverified employer information; never grants employer access. */
  guardCustodianName?: string
  guardCustodianLicenseNumber?: string
  guardFullName?: string
  outOfCityIssuedBy?: string
  outOfCityCounty?: string
  outOfCityIssuedOn?: string
  outOfCityExpiresOn?: string
  /** Q9 explicit answer — "hold a licence from another NY county?" A tri-state on the
   *  details screen ("" | "no" | "yes"); stored so a sworn "no" ≠ "unanswered" (P2.1). */
  outOfCityHeld?: "no" | "yes"
  // Step 3 — household & safeguard
  cohabitants?: CohabitantEntry[]
  safeguardName?: string
  // Q30–31 — safeguarding method + the designated safeguard person
  safeguardMethod?: string
  safeguardAddress?: string
  /** NYPD requires the designated safeguard person to reside in New York State. */
  safeguardState?: "NY"
  safeguardRelation?: string
  safeguardPhone?: string
  // Step 4 — disclosure interview
  arrests?: ArrestEntry[]
  ordersOfProtection?: OopEntry[]
  domesticIncidents?: DomesticEntry[]
  /** Distinguishes the live NYPD portal Q1–16 set from legacy paper Q10–22
   * sessions that used the same `questionnaire` array shape. */
  questionnaireVersion?: "nypd_portal_v1"
  questionnaire?: QuestionAnswer[]
  // Step 5 — carry-specific & history
  trainingStatus?: "completed" | "planned"
  trainingInstructor?: string
  trainingDate?: string
  references?: ReferenceEntry[]
  socialAccounts?: SocialAccount[]
  socialHandles?: string // legacy free-text, kept for older sessions
  isVeteran?: boolean
  isRetiredLeo?: boolean
  hasNameChange?: boolean
  hasOtherLicense?: boolean
  // Q29 — five-year residence + employment histories
  residenceHistory?: AddressHistoryEntry[]
  employmentHistory?: EmploymentHistoryEntry[]
  // Portal tables with no scalar home — firearms currently owned + other licences held.
  firearms?: FirearmEntry[]
  otherLicenses?: OtherLicenseEntry[]
}

/**
 * The applicant's legal address as one human line — "123 Main St Apt 2,
 * Brooklyn, NY". The single source every "suggest my home address" affordance
 * reads (wizard chips/datalists, questionnaire prefills), so the applicant
 * never retypes an address the intake already knows. Skips blanks; "" when
 * nothing is known.
 */
export function formatLegalAddress(a: WizardAnswers): string {
  const street = [a.legalStreet?.trim(), a.legalApt?.trim() ? `Apt ${a.legalApt.trim().replace(/^apt\.?\s*/i, "")}` : ""]
    .filter(Boolean)
    .join(" ")
  const stateZip = [a.legalState?.trim(), a.legalZip?.trim()].filter(Boolean).join(" ")
  return [street, a.legalCity?.trim(), stateZip].filter(Boolean).join(", ")
}

/**
 * A datalist selection supplies a single display string, not structured
 * address fields. Only recognize our own exact suggestion; never guess how to
 * split a manually entered or browser-supplied address.
 */
export function updateResidenceStreet(
  row: AddressHistoryEntry,
  value: string,
  a: WizardAnswers,
): AddressHistoryEntry {
  const home = formatLegalAddress(a)
  if (!a.legalStreet?.trim() || !home || value !== home) return { ...row, address: value }
  return {
    ...row,
    address: a.legalStreet,
    apt: a.legalApt ?? "",
    city: a.legalCity ?? "",
    state: a.legalState ?? "",
    zip: a.legalZip ?? "",
  }
}

/** One readable line per account for the social-media disclosure PDF. */
export function formatSocialAccounts(a: WizardAnswers): string {
  const rows = (a.socialAccounts ?? []).filter((s) => s.handle?.trim())
  if (rows.length) return rows.map((s) => `${s.platform}: ${s.handle.trim()}`).join("\n")
  return a.socialHandles ?? ""
}

export const INTAKE_STEPS = [
  { n: 1, key: "eligibility", label: "Eligibility" },
  { n: 2, key: "identity", label: "Identity & residence" },
  { n: 3, key: "household", label: "Household & safeguard" },
  { n: 4, key: "disclosure", label: "Disclosures" },
  { n: 5, key: "history", label: "Carry & history" },
  { n: 6, key: "review", label: "Review & generate" },
] as const

/**
 * LEGACY ONLY: the old paper Section-B questionnaire, retained so historical
 * intake sessions remain readable. New intake uses PORTAL_DISCLOSURES (NYPD
 * online portal Q1–16) and stamps `questionnaireVersion`.
 *
 * The Section-B questionnaire — the yes/no + explain block, quoted from
 * PD 643-041 (Rev. 11-10) verbatim. Every "yes" binds a narrative.
 *
 * These are the questions NOT already handled by a dedicated disclosure flow:
 * Q23 (arrests) → `arrests`, Q24–26 (orders of protection) → `ordersOfProtection`,
 * Q27 (domestic incident) → `domesticIncidents`, Q28 (alias) → `aliasName`. The
 * coverage map (config/application-coverage.ts) is the source of truth for which
 * question maps where.
 *
 * Q20a is folded into Q20's text (the form asks the same thing about the
 * applicant's own corporate roles and about any officer/director/partner).
 */
export const QUESTIONNAIRE: { no: number; text: string }[] = [
  { no: 10, text: "Had or ever applied for a Handgun License issued by any Licensing Authority in N.Y.S.?" },
  { no: 11, text: "Been discharged from any employment?" },
  { no: 12, text: "Used narcotics or tranquilizers? (List doctor's name, address, telephone number in your explanation.)" },
  { no: 13, text: "Been subpoenaed to, or testified at, a hearing or inquiry conducted by any executive, legislative or judicial body?" },
  { no: 14, text: "Been denied appointment in a civil service system — Federal, State, or Local?" },
  { no: 15, text: "Served in the armed forces of this or any other country?" },
  { no: 16, text: "Received a discharge other than honorable?" },
  { no: 17, text: "Been rejected for military service?" },
  { no: 18, text: "Are you presently engaged in any other employment, business or profession where a need for a firearm exists?" },
  { no: 19, text: "Had or applied for any type of license or permit issued to you by any City, State or Federal agency?" },
  { no: 20, text: "Has any corporation or partnership of which you are an officer, director, or partner — or any officer, director or partner — ever applied for or been issued a license or permit by the Police Department? (Give type, year, license number.)" },
  { no: 21, text: "Suffered from mental illness, or due to mental illness received treatment, been admitted to a hospital or institution, or taken medication? (List doctors/institutions, name, address, phone.)" },
  { no: 22, text: "Have you ever suffered from any disability or condition that may affect your ability to safely possess or use a handgun? (Epilepsy, Diabetes, Fainting Spells, Blackouts, Temporary Loss of Memory or any Nervous Disorder must be listed.)" },
]

export function ageFromDob(dob: string): number {
  const d = new Date(dob)
  const now = new Date("2026-06-27T00:00:00Z") // anchored "today" for deterministic gating
  let age = now.getUTCFullYear() - d.getUTCFullYear()
  const m = now.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--
  return age
}

export interface EligibilityResult {
  blocked: boolean
  reasons: string[]
  jurisdiction: "nyc" | "special_carry"
}

/** Hard eligibility gate: under-21 or any prohibitor → attorney-review track. */
export function eligibilityGate(a: WizardAnswers): EligibilityResult {
  const reasons: string[] = []
  if (a.dob && ageFromDob(a.dob) < 21) reasons.push("Applicant must be at least 21 years old.")
  if (a.prohibitorFelony) reasons.push("A felony or serious-offense conviction is a statutory disqualifier.")
  if (a.prohibitorMentalHealth) reasons.push("A disqualifying mental-health adjudication is present.")
  if (a.prohibitorActiveOop) reasons.push("An active order of protection bars licensure.")
  if (a.prohibitorUnlawfulDrug) reasons.push("Current unlawful drug use is a disqualifier.")
  return {
    blocked: reasons.length > 0,
    reasons,
    jurisdiction: a.residence === "non_resident" ? "special_carry" : "nyc",
  }
}

/**
 * Map wizard answers into the requirements generator's answer shape.
 * `isRenewal` comes from the CASE (cases.is_renewal), not the wizard — the
 * caller passes it in.
 */
/** The generator's conditional flags, resolved from the canonical stores. Defined
 *  here (client-safe) so the server-only resolver in lib/requirements/conditions.ts
 *  and this mapper share one shape without pulling `server-only` into client bundles. */
export interface ConditionFlags {
  hasArrestHistory: boolean
  hasOopHistory: boolean
  hasDomesticIncident: boolean
  hasNameChange: boolean
  isVeteran: boolean
  anyQuestionYes: boolean
  hasCohabitants: boolean
  /** Portal Q7 sub-question: a felony/serious-offense conviction → Certificate of Relief. */
  hasFelonyConviction: boolean
  /** Portal Q17: the confidentiality opt-in → Public Records Exemption form. */
  wantsConfidentiality: boolean
}

/** 38 RCNY §5-03(b) applies to people who reside outside New York State. A
 * Nassau/Suffolk/Westchester address is outside NYC but is not out of state. */
export function isOutOfStateResident(a: Pick<WizardAnswers, "legalState">): boolean {
  const state = (a.legalState ?? "NY").trim().toUpperCase().replace(/\./g, "")
  return state !== "" && state !== "NY" && state !== "NEW YORK"
}

export function toGeneratorAnswers(
  a: WizardAnswers,
  opts: {
    isRenewal?: boolean
    jurisdictionKey?: "nyc" | "special_carry"
    /** Derived armed-guard flags from resolveArmedTrack(); absent for non-sponsored cases. */
    armed?: { isArmedGuard: boolean; needsPreLicenseExemption: boolean; needsCountyLicenseDoc: boolean }
    /** Conditional flags resolved from the CANONICAL stores (deriveConditionFlags).
     *  When present they WIN over the wizard-derived defaults below — a concierge case
     *  has an empty wizard, so these are the only truthful source. */
    conditions?: Partial<ConditionFlags>
  } = {}
): GeneratorAnswers {
  const applicationType = applicationTypeFromLegacy(a) ?? "concealed_carry"
  const category = applicationTypeToGeneratorAnswers(applicationType)
  const c = opts.conditions
  const portalQuestionYes = (no: number) =>
    a.questionnaireVersion === "nypd_portal_v1" &&
    (a.questionnaire ?? []).some((q) => q.no === no && q.yes)
  return {
    ...category,
    isRenewal: !!opts.isRenewal,
    isRetiredLeo: applicationType === "retired_leo" || !!a.isRetiredLeo,
    hasCohabitants: c?.hasCohabitants ?? (a.cohabitants?.length ?? 0) > 0,
    hasArrestHistory: c?.hasArrestHistory ?? (portalQuestionYes(7) || (a.arrests?.length ?? 0) > 0),
    hasOopHistory: c?.hasOopHistory ?? (portalQuestionYes(13) || (a.ordersOfProtection?.length ?? 0) > 0),
    hasDomesticIncident: c?.hasDomesticIncident ?? (portalQuestionYes(15) || (a.domesticIncidents?.length ?? 0) > 0),
    lprUnder7yr: a.citizenship === "lpr" && !!a.lprUnder7yr,
    isVeteran: c?.isVeteran ?? (portalQuestionYes(5) || !!a.isVeteran),
    hasNameChange: c?.hasNameChange ?? (portalQuestionYes(1) || !!a.hasNameChange),
    anyQuestionYes: c?.anyQuestionYes ?? (a.questionnaire ?? []).some((q) => q.yes),
    hasFelonyConviction: !!c?.hasFelonyConviction, // portal-only; no wizard equivalent
    wantsConfidentiality: !!c?.wantsConfidentiality,
    isOutOfStateResident: isOutOfStateResident(a),
    isSpecialCarry: category.isSpecialCarry || opts.jurisdictionKey === "special_carry",
    isArmedGuard: category.isArmedGuard || !!opts.armed?.isArmedGuard,
    needsPreLicenseExemption: !!opts.armed?.needsPreLicenseExemption,
    needsCountyLicenseDoc: !!opts.armed?.needsCountyLicenseDoc,
  }
}
