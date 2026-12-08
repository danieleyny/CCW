import { PORTAL_DISCLOSURES } from "@/lib/disclosures/portal-questions"
import { portalStepsFor, type StepKind, type PortalStepKey } from "@/config/portal-steps"
import {
  FEE_WAIVER_CATEGORIES,
  SPECIAL_CARRY_GUARD_STATEMENT_CONFLICT,
  SWORN_STATEMENTS,
} from "@/lib/disclosures/portal-forms"
import { portalDate, portalHeight, portalWeight, splitStreet, isDayAssumed } from "@/lib/forms/format"
import { portalStep12StatementsFor } from "@/lib/requirements/lon"
import { precinctForZip, PRECINCT_FINDER_URL } from "@/lib/portal/precinct"
import { countyExpiryStatus } from "@/lib/county-license"
import { brand } from "@/config/brand"
import type { ApplicationValues } from "@/lib/forms/application"

/**
 * The STAFF filing-support worksheet — every value in the NYPD ONLINE portal's own
 * ORDER and FORMAT, so staff can QA and guide without hunting or reformatting. Pure +
 * serializable; the page renders preparation copy buttons and red-flags anything
 * missing. The applicant controls the portal and receives their own filing pack.
 *
 * ORDER AND HEADINGS COME FROM `config/portal-steps.ts` — the single source of truth.
 * This builder fills each step's fields; it never invents step order or titles.
 */
export interface WorksheetField {
  label: string
  value: string
  /** Empty and expected → flagged red so a blank never gets typed as a blank answer. */
  missing: boolean
  /** Deliberately entered at filing (SSN, the handgun list) — a labelled blank, not a flag. */
  atFiling?: boolean
  /**
   * The portal never asks this of THIS applicant (Q6 unless Q5=Yes; Q16 non-LEO). A
   * real state — greyed, and EXCLUDED from the missing count. Never the literal
   * string "N/A" typed into an answer box.
   */
  notApplicable?: boolean
  /** A real process/legal conflict: show prominently, never copy as an answer. */
  attention?: boolean
}
export interface WorksheetSection {
  /** Portal step number on the RESOLVED track (differs per track), from portalStepsFor. */
  no: number
  /** The portal's own heading, verbatim, from the resolved track's step list. */
  title: string
  kind: StepKind
  fields: WorksheetField[]
  /** Continuing from this checkpoint cannot be undone in the NYPD portal. */
  irreversible?: boolean
  /** The applicant must personally complete this checkpoint. */
  applicantOnly?: boolean
  /** `uploads`/`checkpoint` steps: what the screen is, since there's nothing to copy. */
  note?: string
}

const s = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v))
/** The tracks whose portal step 3 carries the employer's Gun Custodian block. */
const isGuardTrack = (track?: string | null) => track === "carry_guard" || track === "special_carry_guard"
const isYes = (x: unknown) => x === "yes" || x === "Yes" || x === true
const isNo = (x: unknown) => x === "no" || x === "No" || x === false

function f(label: string, value: string, opts: { atFiling?: boolean; optional?: boolean } = {}): WorksheetField {
  const v = value.trim()
  return { label, value: v, missing: !v && !opts.atFiling && !opts.optional, atFiling: opts.atFiling }
}

/** A real not-applicable field — greyed, never counted as missing, never a typed "N/A". */
function na(label: string, reason: string): WorksheetField {
  return { label, value: `Not applicable — ${reason}`, missing: false, notApplicable: true }
}

/** An unresolved issue that must be visible but must never become portal answer text. */
function attention(label: string, message: string): WorksheetField {
  return { label, value: message, missing: false, attention: true }
}

/** Precinct is DERIVED from the ZIP, never asked (task 7). When the ZIP is in the table
 *  we emit it labelled "derived — verify" (staff can override); otherwise we point staff
 *  at NYPD's Precinct Finder rather than leave a blank required box. */
function precinctField(label: string, zip: string): WorksheetField[] {
  const derived = precinctForZip(zip)
  return derived
    ? [f(`${label} (derived — verify)`, derived)]
    : [f(`${label} — look it up at the NYPD Precinct Finder`, PRECINCT_FINDER_URL, { optional: true })]
}

/** A history date field: renders M/D/YYYY and flags a day we had to assume (the
 *  histories store month-only), so a guessed day on a sworn history is never silent. */
function fDate(label: string, iso: string, opts: { optional?: boolean; presentIfEmpty?: boolean } = {}): WorksheetField {
  const value = portalDate(iso) || (opts.presentIfEmpty ? "Present" : "")
  const flagged = isDayAssumed(iso) ? `${label} (day assumed — confirm)` : label
  return { label: flagged, value, missing: !value && !opts.optional }
}

function addressFields(prefix: string, street: string, apt: string, city: string, state: string, zip: string, optional = false): WorksheetField[] {
  // Building/street are derived here, at render, for STAFF only. The applicant never
  // sees or confirms this split — staff correct a bad one at entry time.
  const { buildingNumber, streetName } = splitStreet(street)
  return [
    f(`${prefix} — Building Number`, buildingNumber, { optional }),
    f(`${prefix} — Street Name`, streetName, { optional }),
    f(`${prefix} — Apt/Unit`, apt, { optional: true }),
    f(`${prefix} — City`, city, { optional }),
    f(`${prefix} — State`, state, { optional }),
    f(`${prefix} — Zip`, zip, { optional }),
  ]
}

export function buildPortalWorksheet(
  v: ApplicationValues,
  disclosures: Record<string, unknown>,
  ctx: {
    applicationType?: string
    isRenewal?: boolean
    phone?: string | null
    email?: string | null
    leo?: boolean
    ssnLast4?: string
    /** Scopes the Letter of Necessity and the step-3 Gun Custodian block (armed guards). */
    licenseTrack?: string | null
    /** The resolved PORTAL flow (portalTrackForCase) — drives the step SEQUENCE. Not the
     *  license_track: "special_carry" is the non-resident individual, which has no
     *  license_track value of its own. */
    portalTrack?: string | null
    /** Retired-LEO fee-waiver qualifier — surfaced on the Special Carry fee-waiver screen. */
    isRetiredLeo?: boolean
    /** CON-01 answers (requirement_answers) — the confidentiality election. */
    confidentiality?: Record<string, unknown>
  }
): WorksheetSection[] {
  // The portal SEQUENCE is flow-specific; content attaches to a step by its stable KEY,
  // never its number (Safekeeping is step 7 on NYC-resident, 8 on Special Carry).
  const steps = portalStepsFor(ctx.portalTrack)
  const byKey = new Map<PortalStepKey, WorksheetField[]>()
  const put = (key: PortalStepKey, fields: WorksheetField[]) => byKey.set(key, fields)

  // Verify Your Information (identity, contact, citizenship, SSN last-4, home/mailing address).
  // Physical description (height/weight/eye/hair) is portal card data — collected in intake
  // (facts group `physical`, exact NYPD option lists) and surfaced here so a gap shows in
  // the tab rather than being discovered in the portal.
  put("verify_info", [
    f("Application Type", ctx.applicationType || "Concealed Carry"),
    f("Are you renewing an existing license/permit?", ctx.isRenewal ? "Yes" : "No"),
    f("First Name", s(v.firstName)),
    f("Last Name", s(v.lastName)),
    f("Middle Initial", s(v.mi), { optional: true }),
    f("Gender", s(v.sex)),
    f("Date of Birth", portalDate(s(v.dob))),
    f("Height", portalHeight(v.height as string)),
    f("Weight", portalWeight(v.weight as string)),
    f("Eye Color", s(v.eyeColor)),
    f("Hair Color", s(v.hairColor)),
    f("Primary Phone", s(v.cellPhone) || s(v.homePhone) || s(ctx.phone)),
    f("Other Phone", s(v.homePhone), { optional: true }),
    f("Email", s(v.email) || s(ctx.email)),
    f("NYS ID", s(v.nysId), { optional: true }),
    f("Are you a U.S. Citizen?", v.citizenship === "Citizen" ? "Yes" : v.citizenship === "Alien" ? "No" : ""),
    // The portal reveals this the moment "U.S. Citizen?" is answered No. It was being
    // collected as a fact but never surfaced here, so a non-citizen's required
    // follow-up field was invisible to whoever was transcribing.
    ...(v.citizenship === "Alien" ? [f("Alien Registration OR Visa Number", s(v.alienReg))] : []),
    f("SSN — Last 4 digits", s(ctx.ssnLast4)),
    ...addressFields("Home Address", s(v.street), s(v.apt), s(v.city), s(v.state), s(v.zip)),
    ...precinctField("Precinct", s(v.zip)),
    f("Mailing address different from home?", v.mailingDifferent ? "Yes" : "No"),
    ...(v.mailingDifferent
      ? addressFields("Mailing Address", s(v.mailingStreet), s(v.mailingApt), s(v.mailingCity), s(v.mailingState), s(v.mailingZip))
      : []),
  ])

  // Residence History (past 5 years). The portal's residence table is eight columns.
  put(
    "residence",
    asRows(v.residenceHistory).flatMap((r, i) => {
      const { buildingNumber, streetName } = splitStreet(s(r.address))
      return [
        fDate(`Row ${i + 1} — From`, s(r.fromMonth)),
        fDate(`Row ${i + 1} — To`, s(r.toMonth), { presentIfEmpty: true }),
        f(`Row ${i + 1} — Building Number`, buildingNumber, { optional: true }),
        f(`Row ${i + 1} — Street Name`, streetName),
        f(`Row ${i + 1} — Apt/Unit/Suite`, s(r.apt), { optional: true }),
        f(`Row ${i + 1} — City`, s(r.city)),
        f(`Row ${i + 1} — State`, s(r.state)),
        f(`Row ${i + 1} — Zip`, s(r.zip)),
        // Country is REQUIRED on every residence row in the portal (optional on the
        // employment table — see step 4). Defaults to United States so the common case
        // is never a red box; a non-US applicant sets it in intake.
        f(`Row ${i + 1} — Country`, s(r.country) || "United States"),
      ]
    })
  )

  // Employment (current employer only; the portal keeps prior jobs on the next screen)
  put("employment", [
    f("Currently employed?", s(v.employed), { optional: true }),
    f("Name of Business", s(v.businessName), { optional: true }),
    f("Job Title", s(v.occupation), { optional: true }),
    f("Industry / type of business", s(v.businessType), { optional: true }),
    f("Current employment start date", portalDate(s(v.employmentStartDate)), { optional: true }),
    ...addressFields("Business Address", s(v.businessStreet), s(v.businessUnit), s(v.businessCity), s(v.businessState), s(v.businessZip), true),
    ...precinctField("Business Precinct", s(v.businessZip)),
    f("Business Phone", s(v.busPhone), { optional: true }),
    // "Please provide your employer's Gun Custodian information" — the block that makes
    // this path different. BOTH fields are required by the portal: a Carry Guard
    // application cannot be submitted without the employer's custodian name and licence
    // number, so they are emitted as required (red when empty), not optional.
    // Only guard tracks see this block on the portal; other licence types never do.
    ...(isGuardTrack(ctx.licenseTrack)
      ? [
          f("Gun Custodian — Name", s(v.custodianName)),
          f("Gun Custodian — License Number", s(v.custodianLicenseNumber)),
          ...(v.custodianFromApplicant ? [attention("Gun custodian — verification", "These details include applicant-provided information. Confirm them with the applicant and employer before relying on them.")] : []),
        ]
      : []),
  ])

  // Employment History (prior employers)
  const empHistory = asRows(v.employmentHistory)
  put(
    "employment_history",
    empHistory.length
      ? empHistory.flatMap((r, i) => [
          f(`History ${i + 1} — Business Name`, s(r.employerName) || s(r.employer), { optional: true }),
          f(`History ${i + 1} — Job Title`, s(r.occupation), { optional: true }),
          fDate(`History ${i + 1} — Start`, s(r.fromMonth), { optional: true }),
          fDate(`History ${i + 1} — End`, s(r.toMonth), { optional: true, presentIfEmpty: true }),
          // The portal requires a full structured address per past employer. The street
          // line is split into Building/Street exactly like the residence rows; there is
          // no Apt on this table, and Country stays optional here (asymmetry with step 2).
          ...addressFields(`History ${i + 1} — Address`, s(r.employerAddress), "", s(r.city), s(r.state), s(r.zip)),
        ])
      : [f("Prior employers", "None listed", { optional: true })]
  )

  // Other / Additional Licenses. Same content, two step keys: the NYC-resident flow
  // titles this "Other Licenses" (step 5); Special Carry titles it "Additional licenses"
  // (step 6, after the out-of-city screen). Built once so the two never drift.
  const otherLicenses = asRecords(v.otherLicenses)
  const guardTrack = isGuardTrack(ctx.licenseTrack)
  const licenseFields = [
    f("Do you have other licenses?", otherLicenses.length ? "Yes" : guardTrack ? (v.hasOtherLicense === true ? "Yes" : v.hasOtherLicense === false ? "No" : "") : "No", { optional: !guardTrack }),
    ...(guardTrack && v.hasOtherLicense === true && !otherLicenses.length ? [attention("Other license details", "A license was indicated, but no license details are listed. Confirm the complete information with the applicant.")] : []),
    ...otherLicenses.flatMap((l, i) => [
      f(`Licence ${i + 1} — Number`, s(l.number), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Licence ${i + 1} — Issuing Agency`, s(l.agency), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Licence ${i + 1} — State & County`, s(l.stateCounty), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Licence ${i + 1} — Date Issued`, portalDate(s(l.issuedOn)), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Licence ${i + 1} — Expiration`, portalDate(s(l.expiresOn)), { optional: !isGuardTrack(ctx.licenseTrack) }),
    ]),
  ]
  put("other_licenses", licenseFields)
  put("additional_licenses", licenseFields)

  // Out of city license information (Special Carry step 5) — the home-county carry
  // licence the whole application rests on. All fields required on the portal. The
  // expiry is the highest-consequence date: when it passes, the NYC licence voids
  // (38 RCNY §5-25), so flag it at 90 days right on the field.
  const countyExp = countyExpiryStatus(s(v.outOfCityExpiresOn) || null)
  const expiryLabel = countyExp.expired
    ? "Expiration Date: EXPIRED — the NYC licence is void until the county licence is renewed"
    : countyExp.expiringSoon
      ? "Expiration Date: expires within 90 days — the NYC licence voids when it lapses"
      : "Expiration Date"
  put("out_of_city", [
    f("Basic License Number", s(v.outOfCityLicenseNumber)),
    f("Issued By", s(v.outOfCityIssuedBy) || "", { optional: !s(v.outOfCityIssuedBy) }),
    f("County", s(v.outOfCityCounty)),
    f("Date Issued", portalDate(s(v.outOfCityIssuedOn))),
    f(expiryLabel, portalDate(s(v.outOfCityExpiresOn))),
  ])

  // Existing Guns
  const firearms = asRecords(v.firearms)
  put("existing_guns", [
    f("Do you currently own any handguns or rifle/shotguns?", firearms.length ? "Yes" : guardTrack ? "" : "No", { optional: !guardTrack }),
    ...firearms.flatMap((g, i) => [
      f(`Firearm ${i + 1} — Make`, s(g.make), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Firearm ${i + 1} — Model`, s(g.model), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Firearm ${i + 1} — Caliber`, s(g.caliber), { optional: !isGuardTrack(ctx.licenseTrack) }),
      f(`Firearm ${i + 1} — Serial`, s(g.serial), { optional: !isGuardTrack(ctx.licenseTrack) }),
      // Portal modal: "Is this firearm licensed?" (Yes/No, required), then the
      // License/Permit Number ONLY when Yes — a real conditional, not a visible optional.
      f(`Firearm ${i + 1} — Is this firearm licensed?`, s(g.licensed)),
      ...(g.licensed === "Yes"
        ? [f(`Firearm ${i + 1} — License/Permit Number`, s(g.licenseNumber))]
        : []),
    ]),
    ...(ctx.isRenewal ? [f("Prior licence number (renewal)", s(v.priorLicenseNumber), { optional: true })] : []),
  ])

  // Safekeeping and Safeguarding (one portal screen: where it's secured + who safeguards it)
  put("safekeeping", [
    f("How will it be secured when not in use?", s(v.safeguardMethod)),
    ...addressFields("Safekeeping Location", s(v.safekeepingStreet), s(v.safekeepingApt), s(v.safekeepingCity), s(v.safekeepingState), s(v.safekeepingZip)),
    f("Safeguard — First Name", s(v.safeguardFirstName)),
    f("Safeguard — Last Name", s(v.safeguardLastName)),
    f("Safeguard — Relationship", s(v.safeguardRelation)),
    f("Safeguard — Email", s(v.safeguardEmail)),
    f("Safeguard — Phone", s(v.safeguardPhone)),
    f("Safeguard — At least 21?", s(v.safeguardIs21)),
    ...addressFields("Safeguard Address", s(v.safeguardAddress), s(v.safeguardApt), s(v.safeguardCity), s(v.safeguardState), s(v.safeguardZip), true),
  ])

  // The disclosure questions, grouped by the portal's own screen ranges (8/9/10 on
  // NYC-resident, 9/10/11 on Special Carry — same ranges, keyed by identity).
  for (const step of steps) {
    if (step.kind !== "questions" || !step.range) continue
    const [lo, hi] = step.range
    put(
      step.key,
      PORTAL_DISCLOSURES.filter((q) => q.no >= lo && q.no <= hi).flatMap((q) => {
        const raw = disclosures[`q${q.no}`]
        // A real not-applicable state — only when genuinely unanswered AND the portal
        // wouldn't ask it. An actual Yes/No always wins over N/A.
        if (raw == null) {
          if (q.conditionalOnYesOf === 5 && !isYes(disclosures.q5)) {
            if (ctx.licenseTrack === "carry_guard" && isNo(disclosures.q5)) {
              return [attention(`${q.no}. ${q.text}`, "NYPD's Carry Guard screen says this follows a Yes to Q5, but its validation required a response even after No. Confirm how to proceed with NYPD; do not assume an answer.")]
            }
            return [na(`${q.no}. ${q.text}`, "only asked if Q5 is Yes")]
          }
          if (q.leoOnly && !ctx.leo) return [na(`${q.no}. ${q.text}`, "law-enforcement applicants only")]
        }
        const answer = isYes(raw) ? "Yes" : isNo(raw) ? "No" : ""
        const out: WorksheetField[] = [{ label: `${q.no}. ${q.text}`, value: answer, missing: !answer }]
        if (isYes(raw) && !q.isConfidentialityRequest) {
          out.push(f(`${q.no}. Explanation`, s(disclosures[`q${q.no}_explain`])))
        }
        return out
      })
    )
  }

  // Step 11 — Confidentiality (the Public-Records Exemption election). Only meaningful
  // when a request is actually being made; otherwise a single "No".
  const con = ctx.confidentiality ?? {}
  const conRequesting = isYes(con.requesting)
  const CON_GROUNDS: [string, string][] = [
    ["g1a", "Active/retired police, peace, probation, parole, corrections officer"],
    ["g1b", "Protected person under a valid order of protection"],
    ["g1c", "Witness in a criminal proceeding"],
    ["g1d", "Juror / grand juror in a criminal proceeding"],
    ["g2", "Safety may be endangered for another reason (explained)"],
    ["g3", "Spouse/partner/household member of a person above"],
    ["g4", "May be subject to unwarranted harassment on disclosure"],
  ]
  const g1bChecked = con.g1b === true || con.g1b === "true" || con.g1b === "on"
  const conFields: WorksheetField[] = [
    f("Requesting confidentiality?", con.requesting == null ? "" : conRequesting ? "Yes" : "No", { optional: true }),
    ...(conRequesting
      ? [
          ...CON_GROUNDS.filter(([k]) => con[k] === true || con[k] === "true" || con[k] === "on").map(([, label]) =>
            f(`Ground — ${label}`, "Checked", { optional: true })
          ),
          f("Additional supportive information", s(con.item5 as string), { optional: true }),
          f("Scope of request", con.election === "all" ? "Apply to all my applications/licences" : con.election === "withdraw" ? "Not submitting / withdraw previous" : "", { optional: true }),
        ]
      : []),
  ]
  // The "withdraw" election is a consequential, easily-missed act: an applicant who
  // already holds confidentiality on another NYC licence and picks B here silently
  // revokes it. Surface it, greyed (not counted as missing), so staff confirm intent.
  if (con.election === "withdraw") {
    conFields.push(na("Review: Withdrawal election", "picking B withdraws any confidentiality request already on file for other NYC licences — confirm this is intended"))
  }
  // Ground 1B is the same fact as disclosure Q14 (protected person on an order of
  // protection). If Q14 is Yes but 1B is unchecked, that is an INCONSISTENCY to review,
  // not an error — the applicant may simply not be requesting confidentiality.
  if (isYes(disclosures.q14) && !g1bChecked) {
    conFields.push(na("Review: Cross-check (Q14 vs Ground 1B)", "Q14 (protected person on an order of protection) is Yes but confidentiality Ground 1B is unchecked — review whether 1B should apply"))
  }
  put("confidentiality", conFields)

  // Step 12 — Letter of Necessity, SCOPED by licence type (a concealed-carry case answers
  // three of six). Render only the applicable statements so a blank never gets flagged.
  // The portal shows FIVE boxes here for Carry Guard; lop1 (the § 5-04 business-need
  // narrative) lives on the Letter of Necessity DOCUMENT, not on this screen. Emitting
  // it would flag a permanent red box staff can never satisfy — and a red flag nobody
  // can clear is how staff learn to ignore red flags.
  put(
    "letter_of_necessity",
    portalStep12StatementsFor(ctx.licenseTrack).map((n) => f(`Statement ${n}`, s(v[`lop${n}`])))
  )

  // Law Enforcement Application Fee Waiver (Special Carry step 13). A qualifying retired
  // officer is exempt from the $340 fee (lib/fees.ts, intake isRetiredLeo). We capture
  // the qualifier, not the specific CPL category — staff pick the matching option in the
  // portal. The category list is shown so the right one is chosen, not guessed.
  put("fee_waiver", [
    f(
      "Does a fee-waiver category apply?",
      ctx.isRetiredLeo == null ? "" : ctx.isRetiredLeo ? "Yes — retired law enforcement (pick the matching category)" : "No — “None of these categories apply to me”",
      { optional: true }
    ),
    ...(ctx.isRetiredLeo
      ? FEE_WAIVER_CATEGORIES.filter((c) => c.value !== "none").map((c) =>
          f(`Category — ${c.label}`, c.cite, { optional: true })
        )
      : []),
  ])

  // Required Statements (Special Carry step 14) — five portal-required textareas.
  // The civilian Special Carry walk proved the two Carry Guard-only labels still block
  // progress. Do not grey them as N/A and do not invent wording: surface the conflict.
  put(
    "sworn_statements",
    SWORN_STATEMENTS.map((st) => {
      const label = `${st.no}. (${st.appliesTo}) ${st.text}`
      if (ctx.portalTrack === "special_carry" && st.guardOnly && !isGuardTrack(ctx.licenseTrack)) {
        return attention(label, SPECIAL_CARRY_GUARD_STATEMENT_CONFLICT.message)
      }
      return f(label, st.prefillFrom ? s(v[st.prefillFrom]) : "")
    })
  )

  // Counsel and Preparer
  const counselYes = v.counselRepresented === "Yes"
  put("counsel_preparer", [
    f("Are you being represented by counsel?", s(v.counselRepresented) || "No", { optional: true }),
    ...(counselYes
      ? [
          f("Counsel — First Name", s(v.counselFirstName), { optional: true }),
          f("Counsel — Last Name", s(v.counselLastName), { optional: true }),
          f("Counsel — Firm", s(v.counselFirm), { optional: true }),
          f("Counsel — Email", s(v.counselEmail), { optional: true }),
          f("Counsel — Phone", s(v.counselPhone), { optional: true }),
        ]
      : []),
    f("Did anyone assist you in preparing the application?", "Yes"),
    f("Assistant — Organization Name", brand.name),
    f("Assistant — Email", brand.contact.email),
    f("Assistant — Phone", brand.contact.phone),
  ])

  // Emit sections strictly in the RESOLVED track's order. The uploads step is transcribed
  // as documents in the tab; checkpoints carry a note instead of fields.
  return steps.map((step) => ({
    no: step.no,
    title: step.title,
    kind: step.kind,
    fields: byKey.get(step.key) ?? [],
    irreversible: step.irreversible,
    applicantOnly: step.applicantOnly,
    note:
      step.kind === "uploads"
        ? "The portal's file uploads — transcribed below as documents, not fields."
        : step.checkpoint,
  }))
}

type Row = { fromMonth?: string; toMonth?: string; address?: string; employer?: string; employerName?: string; employerAddress?: string; occupation?: string; buildingNumber?: string; streetName?: string; streetConfirmed?: boolean; apt?: string; city?: string; state?: string; zip?: string; country?: string }
function asRows(x: unknown): Row[] {
  return Array.isArray(x) ? (x as Row[]) : []
}
function asRecords(x: unknown): Record<string, unknown>[] {
  return Array.isArray(x) ? (x as Record<string, unknown>[]) : []
}
