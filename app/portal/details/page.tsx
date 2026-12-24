import { requirePaidPortal } from "@/lib/portal/paid-gate"
import { redirect } from "next/navigation"
import { getMyCase } from "@/lib/portal"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { resolveFacts } from "@/lib/facts/resolve"
import { hasCaseSsn } from "@/lib/facts/ssn"
import { type FactGroup } from "@/lib/facts/registry"
import { buildFactGroups, DETAIL_FACT_GROUPS } from "@/lib/facts/details-view"
import { SectionEyebrow } from "@/components/shared/section-eyebrow"
import { FactGroups } from "@/components/portal/facts/fact-groups"
import { ApplicationHistory } from "@/components/portal/facts/application-history"
import { FirearmsRecords } from "@/components/portal/facts/firearms-records"
import type { WizardAnswers } from "@/lib/intake/answers"
import { DeepLinkHighlight } from "@/components/portal/concierge/deep-link-highlight"
import { getMessages } from "@/lib/i18n"

export async function generateMetadata() {
  const t = await getMessages()
  return { title: t.pages.detailsTitle }
}

// The applicant's own preparation groups. "sponsor" (the armed-guard company block) is
// appended ONLY for a genuinely sponsored case — see below. A plain concealed-carry
// applicant must never be shown Company legal name / Agency licence / Gun custodian.
/**
 * "Your details" — the preparation form. Every reusable fact captured once, edited
 * in place, propagated to every form. Enter your details here and every
 * questionnaire afterward is nearly empty.
 */
export default async function DetailsPage() {
  await requirePaidPortal()
  const [myCase, t] = await Promise.all([getMyCase(), getMessages()])
  if (!myCase) redirect("/portal")
  const db = await createClient()
  const facts = await resolveFacts(db, myCase.id)
  const hasSsn = await hasCaseSsn(createAdminClient(), myCase.id)
  // The repeatable Q29 histories + Q9 out-of-city licence live in intake_sessions,
  // not the scalar fact layer — load them for the "Application history" section.
  const { data: intakeRow } = await db.from("intake_sessions").select("answers").eq("case_id", myCase.id).maybeSingle()
  const intake = (intakeRow?.answers ?? {}) as WizardAnswers

  // BUG FIX (#8): the sponsor group used to be unconditional, so every applicant saw
  // "THE COMPANY". Show it ONLY for a genuinely sponsored case — the same non-revoked
  // case_sponsorships test the sponsor surface uses.
  const { data: sponsorship } = await db
    .from("case_sponsorships")
    .select("id")
    .eq("case_id", myCase.id)
    .is("revoked_at", null)
    .limit(1)
    .maybeSingle()
  const groupOrder: FactGroup[] = sponsorship ? [...DETAIL_FACT_GROUPS, "sponsor"] : DETAIL_FACT_GROUPS

  // Rows built server-side (registry + form-usage counts stay off the client); the
  // meter and inline saves are then driven from client state. Renewal-only fields (the
  // prior licence number) appear only when the case is a renewal.
  const { groups: groupData, total } = buildFactGroups(facts, hasSsn, groupOrder, true, !!myCase.is_renewal)

  const fx = (k: string) => facts[k] ?? ""

  // Assemble the employer's business address from the split fact keys (mirrors the
  // residence street/unit/city/state/zip layout) so the seeded employment row's
  // "Business address" is populated too, not left blank.
  const employerAddress = [
    [fx("employer.address.street"), fx("employer.unit")].filter(Boolean).join(", "),
    [fx("employer.address.city"), [fx("employer.address.state"), fx("employer.address.zip")].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(", ")

  return (
    <div className="details-page">
      <DeepLinkHighlight />
      <div className="details-page-header">
        <SectionEyebrow>{t.pages.detailsEyebrow}</SectionEyebrow>
        <h1>{t.pages.detailsTitle}</h1>
        <p>{t.pages.detailsLede}</p>
      </div>

      <FactGroups caseId={myCase.id} groups={groupData} total={total} showMeter flagEligibility>
        <ApplicationHistory
          caseId={myCase.id}
          residence={intake.residenceHistory ?? []}
          employment={intake.employmentHistory ?? []}
          employerSeed={{
            employed: fx("employer.employed") === "Yes",
            startDate: fx("employer.startDate"),
            name: fx("employer.name"),
            address: employerAddress,
            occupation: fx("applicant.jobTitle"),
          }}
          outOfCity={{
            number: intake.outOfCityLicenseNumber ?? "",
            county: intake.outOfCityCounty ?? "",
            issuedOn: intake.outOfCityIssuedOn ?? "",
            expiresOn: intake.outOfCityExpiresOn ?? "",
          }}
          outOfCityHeld={intake.outOfCityHeld ?? ""}
        />

        <FirearmsRecords
          caseId={myCase.id}
          firearms={intake.firearms ?? []}
          otherLicenses={intake.otherLicenses ?? []}
        />
      </FactGroups>
    </div>
  )
}
