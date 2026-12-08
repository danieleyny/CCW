import Link from "next/link"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { hasRecentOtp } from "@/lib/armed-guard/identity"
import { GuardEnrollmentForm } from "@/components/portal/guard-enrollment-form"
import { GuardCheckoutCard } from "@/components/portal/armed-guard/guard-checkout-card"
import { GuardResumeButton } from "@/components/portal/guard-resume-button"
import { guardCaseAccess } from "@/lib/armed-guard/access"
import { getMyCase } from "@/lib/portal"
import { DocumentUploader, type CurrentDoc } from "@/components/portal/document-uploader"
import { RequirementsChecklist } from "@/components/portal/requirements-checklist"
import { loadRequirementView } from "@/lib/portal/requirement-view"
import type { DocumentType } from "@/lib/doc-types"
import { GuardPaymentPending } from "@/components/portal/armed-guard/guard-payment-pending"
import { shouldOpenGuardIntake } from "@/lib/armed-guard/post-payment"
import { isApplicantEmployerEvidence } from "@/lib/armed-guard/employer-evidence"
import { SponsorBanner } from "@/components/portal/sponsor/sponsor-banner"
import { GuardPortalStage } from "@/components/portal/armed-guard/guard-portal-stage"
import { GuardPaymentDone } from "@/components/portal/armed-guard/guard-payment-done"
import { GuardWorkspaceOverview } from "@/components/portal/armed-guard/guard-workspace-overview"

export const metadata = { title: "Armed guard enrollment" }

export default async function ArmedGuardPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const auth = await requireRole(["client"])
  const query = await searchParams
  const db = await createClient()
  const { data: enrollment } = await db.from("armed_guard_enrollments")
    .select("id, case_id, payment_id, status, employer_name, discount_price_cents")
    .eq("profile_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle()

  if (!enrollment) {
    const [{ data: user }, { data: claims }] = await Promise.all([db.auth.getUser(), db.auth.getClaims()])
    const verified = user.user?.id === auth.userId && !!user.user.email && !user.user.phone &&
      claims?.claims.sub === auth.userId && hasRecentOtp(claims?.claims.amr)
    if (!verified) return <GuardPortalStage mode="pay"><div className="space-y-4"><h2>Armed guard enrollment</h2>
      <p>Continue setting up your armed guard account and payment. Government and training fees are separate.</p>
      <GuardResumeButton /></div></GuardPortalStage>
    return <GuardPortalStage mode="pay"><div className="space-y-6"><h2>Set up your armed guard account</h2>
      <p>Enter your name and choose a password, then continue to secure payment. The service fee is $1,000; government and training fees are separate.</p>
      <p className="text-sm text-text-mid">We&apos;ll review employer support and the appropriate application path. You submit your own application.</p>
      <GuardEnrollmentForm /></div></GuardPortalStage>
  }

  if (enrollment.status === "paid") {
    const myCase = await getMyCase()
    const access = await guardCaseAccess(enrollment.case_id)
    if (!myCase || myCase.id !== enrollment.case_id || !access.guard || !access.allowed) {
      return <div className="mx-auto max-w-xl space-y-4"><h1 className="font-display text-3xl">We need to check your enrollment</h1><p>We couldn&apos;t confirm this account&apos;s payment and case together. Please contact our team before continuing.</p><Link href="/portal/messages" className="underline">Message our team</Link></div>
    }
    const [intakeResult, docsResult, sponsorResult] = await Promise.all([
      db.from("intake_sessions").select("completed_at, answers").eq("case_id", enrollment.case_id).maybeSingle(),
      db.from("documents").select("id, type, status, review_notes, version, file_path, req_code").eq("case_id", enrollment.case_id).eq("generated", false).order("created_at", { ascending: false }),
      db.from("case_sponsorships").select("id").eq("case_id", enrollment.case_id).is("revoked_at", null).limit(1).maybeSingle(),
    ])
    const intake = intakeResult.data
    if (shouldOpenGuardIntake({ checkout: query.checkout, accessVerified: true, intakeComplete: !!intake?.completed_at, intakeAvailable: !intakeResult.error })) {
      return <GuardPortalStage mode="done"><GuardPaymentDone waived={enrollment.discount_price_cents === 0} amount={enrollment.discount_price_cents ?? 100000} email={auth.email ?? ""} /></GuardPortalStage>
    }
    const categoryResolved = !sponsorResult.error && !!sponsorResult.data && (myCase.license_track === "carry_guard" || myCase.license_track === "special_carry_guard")
    const view = categoryResolved ? await loadRequirementView(db, myCase) : null
    const hasChecklist = !!view && view.items.some((item) => !item.sponsorManaged && item.status !== "na")
    const applicantItems = view?.items.filter((item) => !item.sponsorManaged && item.status !== "na") ?? []
    const answers = (intake?.answers ?? {}) as { guardFullName?: string; guardEmployerName?: string; guardEmployerSupport?: string; otherPistolLicense?: boolean }
    const missingName = !answers.guardFullName?.trim() && myCase.client.full_name === "Armed guard applicant"
    const missingGuardDetails = intake?.completed_at && (missingName || !answers.guardEmployerName?.trim() || !answers.guardEmployerSupport || answers.otherPistolLicense === undefined)
    const uploadTypes: { type: DocumentType; label: string; guide: { steps: string[]; sourceUrl: string; sourceLabel: string } }[] = [
      { type: "id", label: "Government-issued photo ID", guide: { steps: ["Use a clear, legible copy of your current state or federal photo ID.", "Upload all relevant sides. Your team will review it against the current NYPD instructions."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD document list" } },
      { type: "proof_residence", label: "Proof of residence, if available", guide: { steps: ["NYPD lists a current qualifying utility bill or other specified residence evidence.", "Upload a clear copy showing your name and address. Your team will check whether additional documents are needed."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD document list" } },
      { type: "social_security_card", label: "Social Security card, if available", guide: { steps: ["NYPD lists a Social Security card in its general document checklist.", "Upload a clear copy here, not in an email or message. Your team will review it securely."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD document list" } },
      { type: "driving_abstract", label: "New York lifetime driving abstract, if available", guide: { steps: ["Request your lifetime driving record from the New York DMV and upload the record, not a receipt or screenshot.", "If you lived in another state during the past five years, tell our team: additional records may be needed."], sourceUrl: "https://dmv.ny.gov/records/get-my-own-driving-record-abstract", sourceLabel: "New York DMV driving records" } },
      { type: "security_guard_registration", label: "Security guard registration, if available", guide: { steps: ["If you already have a New York security guard registration, share a readable copy.", "If you don't have it or are unsure, message our team before assuming which registration applies."], sourceUrl: "https://dos.ny.gov/security-guard", sourceLabel: "NYS security guard registration" } },
      { type: "guard_preassignment_cert", label: "Guard training certificate, if available", guide: { steps: ["Share a copy of an existing security guard training certificate, if you have one.", "The appropriate training depends on your registration, prior training and applicable exemptions."], sourceUrl: "https://dos.ny.gov/security-guard-training-requirements", sourceLabel: "NYS training requirements" } },
      { type: "firearms_course_cert", label: "Firearms training certificate, if available", guide: { steps: ["Share any existing firearms training certificate for review.", "If you do not already hold a pistol license, confirm the correct training sequence with NYPD and an approved school before enrolling."], sourceUrl: "https://dos.ny.gov/security-guard-training-requirements", sourceLabel: "NYS training requirements" } },
      { type: "other_license", label: "Other firearms license or permit, if available", guide: { steps: ["If you hold a firearms license or permit, share clear copies of the front and back.", "List applicable licenses in your intake and tell your team if you have more than one; they will check how NYPD requests each copy."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD document list" } },
      { type: "child_support_cert", label: "Child support certification, if available", guide: { steps: ["Share the completed certification if you already have it.", "If you do not have the current form, ask your team before signing or uploading it."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD document list" } },
    ]
    const employerUploadTypes: { type: DocumentType; label: string; guide: { steps: string[]; sourceUrl: string; sourceLabel: string } }[] = [
      { type: "carry_guard_company_form", label: "Company Carry Guard application", guide: { steps: ["Give the official company application to your employer or gun custodian.", "The form calls for the applicant and the listed company officials to sign before a notary. Ask your employer to coordinate its sections.", "Upload the completed copy here for your team to review."], sourceUrl: "https://licensing.nypdonline.org/additional-forms/forms-company", sourceLabel: "NYPD company application" } },
      { type: "letter_of_necessity", label: "Employer letter of necessity", guide: { steps: ["Ask your employer or gun custodian for the letter of necessity for your Carry Guard application.", "Upload the letter you receive. Your team can review whether it contains the information requested by NYPD."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD required documents" } },
      { type: "sponsor_hours_worksheet", label: "20-hour worksheet", guide: { steps: ["Ask your employer or gun custodian for the NYPD 20-hour worksheet.", "Upload the completed worksheet. If the employer is unsure which form to use, ask your team for help."], sourceUrl: "https://licensing.nypdonline.org/app-instruction/requireddocs", sourceLabel: "NYPD required documents" } },
    ]
    const currentByType: Partial<Record<DocumentType, CurrentDoc>> = {}
    if (!docsResult.error) await Promise.all([...uploadTypes, ...employerUploadTypes].map(async (entry) => {
      const isEmployerDocument = employerUploadTypes.some((item) => item.type === entry.type)
      const doc = docsResult.data?.find((d) => d.type === entry.type && d.file_path && (!isEmployerDocument || isApplicantEmployerEvidence(d, myCase.client.id)))
      if (!doc) return
      const signed = await db.storage.from("documents").createSignedUrl(doc.file_path!, 300)
      currentByType[entry.type] = { status: doc.status, review_notes: doc.review_notes, version: doc.version, signedUrl: signed.data?.signedUrl ?? null }
    }))
    return <div className="concierge-page mx-auto max-w-5xl space-y-7">
      <GuardWorkspaceOverview
        firstName={myCase.client.full_name === "Armed guard applicant" ? "" : myCase.client.full_name.trim().split(/\s+/)[0]}
        intake={intakeResult.error ? "unavailable" : intake?.completed_at ? "complete" : "incomplete"}
        checklist={sponsorResult.error ? "unavailable" : hasChecklist ? "ready" : "review"}
        waived={enrollment.discount_price_cents === 0}
        completed={applicantItems.filter((item) => item.status === "satisfied").length}
        total={applicantItems.length}
      />
      <SponsorBanner caseId={myCase.id} />
      <section className="rounded-lg border border-brass/40 bg-brass/8 p-5">
        <h2 className="text-lg font-semibold">{intakeResult.error ? "We couldn't load your intake status" : intake?.completed_at ? "Your intake is saved" : "Start with your intake"}</h2>
        <p className="mt-1 text-sm text-text-mid">{intakeResult.error ? "Please refresh or message our team before relying on this status." : intake?.completed_at ? "Review or update your answers whenever needed." : "Tell us about yourself, your work and your application. Your answers save as you go."}</p>
        <Link href={intakeResult.error ? "/portal/messages" : "/portal/intake"} className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-brass px-5 text-sm font-semibold text-brand-foreground">{intakeResult.error ? "Message our team" : intake?.completed_at ? "Review my answers" : "Start my intake"}</Link>
      </section>
      {missingGuardDetails && <section className="rounded-lg border border-warn/30 bg-warn/10 p-5"><h2 className="font-semibold">Help us review your guard path</h2><p className="mt-1 text-sm">In your intake, please add what you know about:</p><ul className="mt-2 list-disc pl-5 text-sm">{missingName && <li>Your full name as shown on your ID</li>}{!answers.guardEmployerName?.trim() && <li>Your security company or employer</li>}{!answers.guardEmployerSupport && <li>Whether your employer supports your application</li>}{answers.otherPistolLicense === undefined && <li>Whether you hold another pistol license or permit</li>}</ul><p className="mt-2 text-sm">If you&apos;re unsure, tell our team. Open your intake, choose “Review &amp; edit my answers,” and save it again when finished.</p><Link href="/portal/intake" className="mt-2 inline-block text-sm font-semibold underline">Update my intake</Link></section>}
      {!hasChecklist && <section className="rounded-lg border border-hairline bg-card p-5"><h2 className="text-lg font-semibold">{sponsorResult.error ? "We couldn't load your checklist status" : "Your team will review the next steps"}</h2><p className="mt-2 text-sm text-text-mid">{sponsorResult.error ? "Please refresh or message our team; your checklist status is temporarily unavailable." : "We need to review your employer information and confirm the appropriate application category before preparing your application-specific checklist. You can complete your intake and share existing documents now."}</p><Link href="/portal/messages" className="mt-3 inline-block text-sm font-semibold underline">Message our team</Link></section>}
      {hasChecklist && view && <section id="guard-checklist" className="scroll-mt-32 space-y-3"><h2 className="text-xl font-semibold">Your application checklist</h2><RequirementsChecklist items={view.items} caseId={myCase.id} clientId={myCase.client.id} prefills={view.prefills} generated={view.generated} currentByReq={view.currentByReq} referenceProgress={view.referenceProgress} cohabitantProgress={view.cohabitantProgress} dmvApplicant={view.dmvApplicant} signatureOnFile={view.signatureOnFile} feeSummary={view.feeSummary} feeReceipts={view.feeReceipts} caseSponsored={view.items.some((item) => item.sponsorManaged)} licenseTrack={myCase.license_track} isConcierge /></section>}
      <section id="documents" className="scroll-mt-32 space-y-4"><div><h2 className="text-xl font-semibold">Share documents with your team</h2><p className="mt-1 text-sm text-text-mid">Upload any of these you already have. This is not a final list of required documents; your team will review each file.</p></div>
        <details className="rounded-lg border border-hairline bg-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">What documents should I start gathering?</summary>
          <p className="mt-2 text-text-mid">NYPD&apos;s published list includes the items below, depending on your circumstances. This is a preparation guide, not your final personalized checklist. Your team will review what applies and the current NYPD instructions.</p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-text-mid">
            <li><strong>Identity and residence:</strong> photo ID, proof of date of birth, Social Security card, citizenship or lawful-residence documents, proof of residence, and a New York State DMV lifetime driving abstract.</li>
            <li><strong>People and acknowledgments:</strong> applicable character references, cohabitant paperwork, safeguard acknowledgment and photo ID, and the affirmation of understanding. Check the current NYPD instructions for who must sign and when notarization is required.</li>
            <li><strong>Employer paperwork:</strong> the company Carry Guard form, employer letter of necessity and 20-hour worksheet, as applicable. Authorized signers must complete their own portions.</li>
            <li><strong>Training and registration:</strong> copies of any existing security-guard registration and training. NYPD lists a 47-hour certificate; confirm the sequence and any applicable exceptions before enrolling.</li>
            <li><strong>Other records, if applicable:</strong> child-support certification; existing firearms licenses; name-change, military, arrest, court or protection-order records and explanations. Follow the exact NYPD questions and seek a New York attorney&apos;s advice about your circumstances.</li>
          </ul>
          <a className="mt-3 inline-block font-semibold underline" href="https://licensing.nypdonline.org/app-instruction/requireddocs" target="_blank" rel="noopener noreferrer">Open NYPD required documents (opens in a new tab)</a>
        </details>
        <details className="rounded-lg border border-hairline bg-card p-4 text-sm"><summary className="cursor-pointer font-semibold">When should I take the 47-hour course?</summary><p className="mt-2 text-text-mid">NYPD lists a 47-hour certificate for Carry Guard applicants. New York State says a valid NY pistol license and security guard registration are needed to attend the course. If you do not already have a license, confirm the correct sequence with NYPD and an approved school before enrolling. Training exemptions or waivers may apply in some circumstances.</p><a className="mt-2 inline-block font-semibold underline" href="https://dos.ny.gov/security-guard-training-requirements" target="_blank" rel="noopener noreferrer">Read state training requirements (opens in a new tab)</a></details>
        <details className="rounded-lg border border-hairline bg-card p-4 text-sm"><summary className="cursor-pointer font-semibold">Who can be my safeguard, and what should they provide?</summary><p className="mt-2 text-text-mid">NYPD&apos;s current application screens are inconsistent about New York residency. Our team will help you confirm the current requirement with NYPD. Your safeguard is a different role from your employer&apos;s gun custodian.</p><p className="mt-2 text-text-mid">The Carry Guard upload screen asks for the safeguard&apos;s photo ID and mentions the front and back of any firearm licenses. NYPD also lists a safeguard acknowledgment. Ask the team to confirm the current upload instructions rather than assuming which documents should be combined.</p></details>
        {docsResult.error ? <p role="alert" className="text-sm text-warn">We couldn&apos;t load your documents. Please refresh or message our team.</p> : <div className="grid gap-3 md:grid-cols-2">{uploadTypes.map((item) => <DocumentUploader key={item.type} caseId={myCase.id} clientId={myCase.client.id} type={item.type} label={item.label} guide={item.guide} current={currentByType[item.type] ?? null} conciergeVoice shareIfAvailable separateCamera />)}</div>}
      </section>
      <section id="employer-documents" className="scroll-mt-32 space-y-4 rounded-lg border border-hairline bg-card p-5">
        <div><h2 className="text-xl font-semibold">Employer paperwork</h2>
          <p className="mt-2 text-sm text-text-mid">Ask your company&apos;s gun custodian for its Carry Guard paperwork. If the company gives you copies, upload them here for our team to review. You do not need to give the company access to your account.</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-text-mid"><li>Share the official company form with your employer.</li><li>Ask your employer for the completed company form, its letter of necessity and the 20-hour worksheet, as applicable.</li><li>Upload the copies below. Our team will check what is needed for your specific application.</li></ol>
          <p className="mt-3 text-sm text-text-mid">The authorized people must complete and sign their own sections, including notarization where required. An upload does not replace their signatures or automatically complete an employer requirement.</p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold"><a className="underline" href="https://licensing.nypdonline.org/additional-forms/forms-company" target="_blank" rel="noopener noreferrer">Open NYPD company form (new tab)</a><a className="underline" href="https://licensing.nypdonline.org/app-instruction/requireddocs" target="_blank" rel="noopener noreferrer">Open NYPD document checklist (new tab)</a></p>
        </div>
        {docsResult.error ? <p role="alert" className="text-sm text-warn">We couldn&apos;t load your documents. Please refresh or message our team.</p> : <div className="grid gap-3 md:grid-cols-2">{employerUploadTypes.map((item) => <DocumentUploader key={item.type} caseId={myCase.id} clientId={myCase.client.id} type={item.type} label={item.label} guide={item.guide} current={currentByType[item.type] ?? null} conciergeVoice shareIfAvailable separateCamera />)}</div>}
      </section>
      <p className="text-sm text-text-mid">Your employer cannot access your private information without the required consent. Government and training fees are separate.</p>
    </div>
  }

  if (enrollment.status === "review") return <GuardPortalStage mode="review"><div className="space-y-4">
    <h2>Your payment needs a review</h2>
    <p>Our team needs to check the payment before you continue. Please contact us and we&apos;ll help you with the next step.</p>
    <a href="mailto:gunlicensenyc@gmail.com" className="underline">Email Gun License NYC</a>
  </div></GuardPortalStage>

  if (query.checkout === "return") return <GuardPortalStage mode="processing"><GuardPaymentPending /></GuardPortalStage>

  const testMode = process.env.ARMED_GUARD_TEST_ONLY === "true"
  const reservedPrice = enrollment.status === "checkout_started" ? enrollment.discount_price_cents ?? 100000 : null
  return <GuardPortalStage mode="pay"><GuardCheckoutCard testMode={testMode} processing={false} reservedPrice={reservedPrice} email={auth.email ?? ""} canceled={query.checkout === "canceled"} /></GuardPortalStage>
}
