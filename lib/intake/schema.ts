/**
 * V3-P0.6 — zod boundary for the intake wizard. Two layers:
 *
 *  1. `wizardAnswersSchema` — SHAPE validation. Every field optional (the wizard
 *     saves partial progress), but anything present must be the right type and
 *     within sane bounds. Unknown keys are stripped, so nothing unvalidated can
 *     reach the jsonb column.
 *
 *  2. `completionIssues()` — BUSINESS rules enforced when the applicant hits
 *     "Generate my requirements": DOB present, every applicable live-portal
 *     disclosure explicitly answered (with a narrative for each Yes), complete
 *     arrest rows, coherent training dates, and valid emails on any references
 *     they chose to enter. Reference count remains a checklist/CP-5 concern.
 *
 * No `server-only` so the wizard runs the same rules client-side for inline errors.
 */
import { z } from "zod"
import { ageFromDob, type WizardAnswers } from "./answers"
import { PORTAL_DISCLOSURES } from "@/lib/disclosures/portal-questions"
import { SAFEGUARD_NY_RESIDENCY_ERROR, isNewYorkState } from "@/lib/safeguard/residency"
import {
  APPLICATION_TYPES,
  applicationTypeFromLegacy,
  applicationTypeNeedsCarryTraining,
  isPremisesApplication,
  type ApplicationType,
} from "@/lib/application-types"

const short = z.string().max(200)
const narrative = z.string().max(8000)
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .or(z.literal(""))

const cohabitantSchema = z.object({
  name: short,
  relationship: z.string().max(100).optional(),
  email: z.string().max(320).optional(),
})
const arrestSchema = z.object({
  occurredOn: isoDay.optional(),
  jurisdiction: short.optional(),
  disposition: short.optional(),
  narrative: narrative.optional(),
})
const oopSchema = z.object({
  occurredOn: isoDay.optional(),
  jurisdiction: short.optional(),
  narrative: narrative.optional(),
})
const domesticSchema = z.object({
  occurredOn: isoDay.optional(),
  narrative: narrative.optional(),
})
const questionSchema = z.object({
  no: z.number().int().min(1).max(60),
  yes: z.boolean(),
  narrative: narrative.optional(),
})
const referenceSchema = z.object({
  name: short,
  email: z.string().max(320).optional(),
})
const socialSchema = z.object({
  platform: z.string().max(40),
  handle: z.string().max(200),
})
const firearmSchema = z.object({
  make: short.optional(),
  model: short.optional(),
  caliber: z.string().max(100).optional(),
  serial: z.string().max(120).optional(),
  licensed: z.enum(["Yes", "No"]).optional(),
  licenseNumber: z.string().max(120).optional(),
})
const otherLicenseSchema = z.object({
  number: z.string().max(120).optional(),
  agency: short.optional(),
  stateCounty: short.optional(),
  issuedOn: isoDay.optional(),
  expiresOn: isoDay.optional(),
})
const yearMonth = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Use YYYY-MM")
  .or(z.literal(""))
const addressHistorySchema = z.object({
  fromMonth: yearMonth.optional(),
  toMonth: yearMonth.optional(),
  address: z.string().max(400).optional(),
  apt: z.string().max(40).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(40).optional(),
  zip: z.string().max(20).optional(),
  country: z.string().max(100).optional(),
})
const employmentHistorySchema = z.object({
  fromMonth: yearMonth.optional(),
  toMonth: yearMonth.optional(),
  employerName: z.string().max(200).optional(),
  employerAddress: z.string().max(300).optional(),
  // Legacy combined field — kept optional so in-progress sessions that still
  // hold `employer` survive the .strip() and can be coalesced on read.
  employer: z.string().max(400).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(40).optional(),
  zip: z.string().max(20).optional(),
  occupation: short.optional(),
})

export const wizardAnswersSchema = z
  .object({
    // Step 1 — eligibility pre-screen
    dob: isoDay.optional(),
    residence: z.enum(["nyc", "non_resident"]).optional(),
    applicationType: z.enum(APPLICATION_TYPES).optional(),
    licenseType: z.enum(["carry", "premises", "premise_residence"]).optional(),
    nycCarryIntent: z.enum(["personal", "armed_assignment"]).optional(),
    borough: z.string().max(40).optional(),
    prohibitorFelony: z.boolean().optional(),
    prohibitorMentalHealth: z.boolean().optional(),
    prohibitorActiveOop: z.boolean().optional(),
    prohibitorUnlawfulDrug: z.boolean().optional(),
    // Step 2 — identity & residence
    photoIdType: z.string().max(100).optional(),
    citizenship: z.enum(["citizen", "lpr"]).optional(),
    lprUnder7yr: z.boolean().optional(),
    residenceProof: z.string().max(100).optional(),
    // Step 2 — full Section-A identity (Phase 2 field coverage)
    middleInitial: z.string().max(4).optional(),
    aliasName: short.optional(),
    legalStreet: short.optional(),
    legalApt: z.string().max(40).optional(),
    legalCity: z.string().max(100).optional(),
    legalState: z.string().max(40).optional(),
    legalZip: z.string().max(20).optional(),
    alienRegistrationNumber: z.string().max(40).optional(),
    placeOfBirth: short.optional(),
    heightInches: z.number().int().min(24).max(96).optional(),
    weightLbs: z.number().int().min(50).max(700).optional(),
    sex: z.string().max(20).optional(),
    hairColor: z.string().max(30).optional(),
    eyeColor: z.string().max(30).optional(),
    // Employment / business the licence is for (fields 5–8)
    businessName: short.optional(),
    businessType: short.optional(),
    businessStreet: short.optional(),
    businessCity: z.string().max(100).optional(),
    businessState: z.string().max(40).optional(),
    businessZip: z.string().max(20).optional(),
    businessPhone: z.string().max(40).optional(),
    occupation: short.optional(),
    // Out-of-city licence (Special Carry — field 9)
    outOfCityLicenseNumber: z.string().max(60).optional(),
    outOfCityIssuedBy: short.optional(),
    outOfCityCounty: z.string().max(100).optional(),
    outOfCityIssuedOn: isoDay.optional(),
    outOfCityExpiresOn: isoDay.optional(),
    outOfCityHeld: z.enum(["no", "yes"]).optional(),
    homeCountyPistolLicense: z.enum(["yes", "no", "unsure"]).optional(),
    nycAssignment: z.boolean().optional(),
    otherPistolLicense: z.boolean().optional(),
    guardEmployerName: z.string().max(200).optional(),
    guardEmployerSupport: z.enum(["yes", "no", "unsure"]).optional(),
    guardContactName: z.string().max(200).optional(),
    guardContactRole: z.string().max(120).optional(),
    guardContactEmail: z.string().max(254).optional(),
    guardContactPhone: z.string().max(40).optional(),
    guardContactPermission: z.enum(["yes", "no", "unsure"]).optional(),
    guardCustodianName: z.string().max(200).optional(),
    guardCustodianLicenseNumber: z.string().max(120).optional(),
    guardFullName: z.string().max(200).optional(),
    // Step 3 — household & safeguard
    cohabitants: z.array(cohabitantSchema).max(20).optional(),
    safeguardName: short.optional(),
    // Q30–31 safeguarding
    safeguardMethod: narrative.optional(),
    safeguardAddress: short.optional(),
    safeguardState: z.enum(["NY"]).optional(),
    safeguardRelation: z.string().max(100).optional(),
    safeguardPhone: z.string().max(40).optional(),
    // Step 4 — disclosures
    arrests: z.array(arrestSchema).max(50).optional(),
    ordersOfProtection: z.array(oopSchema).max(50).optional(),
    domesticIncidents: z.array(domesticSchema).max(50).optional(),
    questionnaireVersion: z.literal("nypd_portal_v1").optional(),
    questionnaire: z.array(questionSchema).max(40).optional(),
    // Step 5 — carry-specific & history
    trainingStatus: z.enum(["completed", "planned"]).optional(),
    trainingInstructor: short.optional(),
    trainingDate: isoDay.optional(),
    references: z.array(referenceSchema).max(10).optional(),
    socialAccounts: z
      .array(socialSchema)
      .max(30)
      .transform((rows) => rows.filter((r) => r.platform.trim() || r.handle.trim()))
      .optional(),
    socialHandles: z.string().max(2000).optional(), // legacy free-text
    isVeteran: z.boolean().optional(),
    isRetiredLeo: z.boolean().optional(),
    hasNameChange: z.boolean().optional(),
    hasOtherLicense: z.boolean().optional(),
    // Q29 — five-year histories
    residenceHistory: z.array(addressHistorySchema).max(20).optional(),
    employmentHistory: z.array(employmentHistorySchema).max(20).optional(),
    firearms: z.array(firearmSchema).max(50).optional(),
    otherLicenses: z.array(otherLicenseSchema).max(50).optional(),
  })
  .strip()

export type ParsedWizardAnswers = z.infer<typeof wizardAnswersSchema>

export const REQUIRED_REFERENCES = 4
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface CompletionOpts {
  /** From cases.is_renewal — renewals are exempt from references (38 RCNY §5-05(c)). */
  isRenewal?: boolean
  /** From cases.license_track — armed-guard (Carry Guard) needs the base two only. */
  licenseTrack?: "concealed_carry" | "carry_guard" | "special_carry_guard" | "sponsored_unresolved"
  /** Canonical case category; wins over historical wizard fields. */
  applicationType?: ApplicationType | null
}

/**
 * Track- and renewal-aware reference count: carry/special = 4 (≥2 non-family),
 * premises = 2 (non-family), armed guard (Carry Guard) = 2, renewals = 0
 * (exempt, §5-05(c)).
 */
export function requiredReferences(a: WizardAnswers, opts: CompletionOpts = {}): number {
  if (opts.isRenewal) return 0
  if (opts.licenseTrack === "carry_guard" || opts.licenseTrack === "special_carry_guard") return 2
  const applicationType = opts.applicationType ?? applicationTypeFromLegacy(a) ?? "concealed_carry"
  if (isPremisesApplication(applicationType)) return 2
  return REQUIRED_REFERENCES
}

/**
 * Step-5 rules. References are OPTIONAL at intake — an applicant often doesn't
 * have them yet, so intake NEVER blocks on the reference count. The references
 * requirement (REF-01/REF-02) still lives on the checklist, and the CP-5
 * pre-filing gate enforces the full notarized set before anything is filed
 * (lib/qa-gate.ts). Here we only catch a reference whose email was TYPED but
 * malformed — so the invite can actually send — and the training-date coherence
 * rule. A blank reference (name only, or nothing) is fine; add it later.
 */
export function historyStepIssues(a: WizardAnswers, opts: CompletionOpts = {}): string[] {
  const issues: string[] = []

  for (const r of a.references ?? []) {
    if (r.email?.trim() && !EMAIL_RE.test(r.email.trim())) {
      const who = r.name?.trim() || r.email.trim()
      issues.push(`Reference "${who}" has an invalid email — fix it or clear it (you can add references later).`)
    }
  }

  const applicationType = opts.applicationType ?? applicationTypeFromLegacy(a) ?? "concealed_carry"
  // Training details only make sense for a category that requires carry
  // training. Premise Residence never fails intake on a carry-course date.
  if (applicationTypeNeedsCarryTraining(applicationType) && a.trainingStatus === "completed" && !a.trainingDate) {
    issues.push("Add your training completion date, or set training to “not yet”.")
  }

  return issues
}

/** The exact portal questions applicable to this applicant. Q6 follows Q5; Q16
 * is law-enforcement-only. An old unversioned paper questionnaire never counts
 * as an answer to the live portal set. */
export function applicablePortalDisclosures(a: WizardAnswers) {
  const answers = a.questionnaireVersion === "nypd_portal_v1" ? a.questionnaire ?? [] : []
  const byNo = new Map(answers.map((q) => [q.no, q]))
  return PORTAL_DISCLOSURES.filter((q) => {
    if (q.leoOnly && !a.isRetiredLeo) return false
    if (q.conditionalOnYesOf && byNo.get(q.conditionalOnYesOf)?.yes !== true) return false
    return true
  })
}

/** Step-4 rules: all applicable live portal questions must have an explicit
 * answer, every Yes needs its explanation, and each structured arrest row must
 * be complete. This is candor-maximizing: unanswered is never treated as No. */
export function disclosureStepIssues(a: WizardAnswers): string[] {
  const issues: string[] = []
  const answers = a.questionnaireVersion === "nypd_portal_v1" ? a.questionnaire ?? [] : []
  const byNo = new Map(answers.map((q) => [q.no, q]))
  const applicable = applicablePortalDisclosures(a)
  const missing = applicable.filter((q) => !byNo.has(q.no)).map((q) => `Q${q.no}`)
  if (missing.length) {
    issues.push(`Answer every applicable NYPD disclosure question (missing ${missing.join(", ")}).`)
  }
  for (const q of applicable) {
    const answer = byNo.get(q.no)
    if (answer?.yes && !q.conditionalOnYesOf && !answer.narrative?.trim()) {
      issues.push(`Q${q.no} is Yes — add the explanation NYPD asks for.`)
    }
  }
  ;(a.arrests ?? []).forEach((ar, i) => {
    if (!ar.jurisdiction?.trim() || !ar.disposition?.trim()) {
      issues.push(`Arrest / summons #${i + 1} needs its court/jurisdiction and disposition.`)
    }
  })
  return issues
}

/** Step-1 rules (the hard under-21/prohibitor gate runs separately). */
export function eligibilityStepIssues(a: WizardAnswers, opts: CompletionOpts = {}): string[] {
  const issues: string[] = []
  if (!a.dob) issues.push("Enter your date of birth.")
  else if (ageFromDob(a.dob) < 21) issues.push("You must be at least 21 years old.")
  if (!a.residence) issues.push("Select your residence status.")
  const sponsoredGuard =
    opts.licenseTrack === "carry_guard" ||
    opts.licenseTrack === "special_carry_guard" ||
    opts.licenseTrack === "sponsored_unresolved"
  if (a.residence === "non_resident" && !sponsoredGuard && !a.nycCarryIntent) {
    issues.push("Select whether you intend to carry for personal protection or an armed work assignment in NYC.")
  }
  return issues
}

/** Direct guard signups initially have no name, and an outside-NYC state must
 * never be silently assumed from an empty address field. */
export function guardIdentityIssues(a: WizardAnswers): string[] {
  return [
    ...(!a.guardFullName?.trim() ? ["Enter your full name as it appears on your ID."] : []),
    ...(a.residence === "non_resident" && !a.legalState?.trim() ? ["Enter the state where you live."] : []),
  ]
}

/**
 * Business rules for "Generate my requirements". Returns human-readable issues;
 * empty array = good to generate. (Disclosure narratives may still be finished
 * at the review step — the submission guard blocks filing until they exist.)
 */
export function completionIssues(a: WizardAnswers, opts: CompletionOpts = {}): string[] {
  return [
    ...eligibilityStepIssues(a, opts).map((m) => `${m} (step 1)`),
    ...householdStepIssues(a).map((m) => `${m} (step 3)`),
    ...safeguardStepIssues(a).map((m) => `${m} (step 3)`),
    ...disclosureStepIssues(a).map((m) => `${m} (step 4)`),
    ...historyStepIssues(a, opts).map((m) => `${m} (step 5)`),
  ]
}

/** A listed adult needs enough information for the automatic affidavit invite. */
export function householdStepIssues(a: WizardAnswers): string[] {
  const rows = a.cohabitants ?? []
  const incomplete = rows.findIndex((person) => !person.name?.trim() || !person.relationship?.trim())
  if (incomplete !== -1) {
    return [`Household member #${incomplete + 1} needs a full name and relationship.`]
  }
  const missingEmail = rows.findIndex((person) => !person.email?.trim())
  if (missingEmail !== -1) {
    return [`Household member #${missingEmail + 1} needs an email so we can send their affidavit securely.`]
  }
  const invalidEmail = rows.findIndex((person) => !z.string().email().safeParse(person.email?.trim()).success)
  return invalidEmail === -1 ? [] : [`Household member #${invalidEmail + 1} needs a valid email address.`]
}

/** Once a safeguard nomination is started, NY residency must be confirmed. */
export function safeguardStepIssues(a: WizardAnswers): string[] {
  const safeguardStarted = [a.safeguardName, a.safeguardAddress, a.safeguardRelation, a.safeguardPhone]
    .some((value) => typeof value === "string" && value.trim() !== "")
  if (safeguardStarted && !isNewYorkState(a.safeguardState)) {
    return [SAFEGUARD_NY_RESIDENCY_ERROR]
  }
  return []
}
