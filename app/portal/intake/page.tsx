import { requirePaidPortal } from "@/lib/portal/paid-gate"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getMyCase } from "@/lib/portal"
import { evaluateSubmissionGuard } from "@/lib/intake/process"
import type { WizardAnswers } from "@/lib/intake/answers"
import { ensureIntakeSession } from "./actions"
import { IntakeWizard } from "@/components/portal/intake/intake-wizard"
import { AI_ENABLED } from "@/lib/ai"
import { guardCaseAccess } from "@/lib/armed-guard/access"
import { redirect } from "next/navigation"
import {
  applicationTypeToLegacyLicenseType,
  isPremisesApplication,
  type ApplicationType,
} from "@/lib/application-types"

export const metadata = { title: "Application intake" }

export default async function IntakePage() {
  await requirePaidPortal()
  const myCase = await getMyCase()
  if (!myCase) {
    return (
      <p className="rounded-lg border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
        Your case isn&apos;t set up yet.
      </p>
    )
  }

  // A sponsored (company-referred) applicant completes their OWN intake — the sponsor
  // never supplies the applicant's identity or disclosures. Show a clear first-run
  // prompt explaining why the interview comes first.
  const admin = createAdminClient()
  const { data: sp } = await admin
      .from("case_sponsorships")
      .select("sponsor:sponsors(legal_name)")
      .eq("case_id", myCase.id)
      .is("revoked_at", null)
      .limit(1)
      .maybeSingle()
  const guardAccess = await guardCaseAccess(myCase.id)
  if (!guardAccess.allowed) redirect("/portal/armed-guard")
  if (!myCase.application_type && !sp && !guardAccess.guard) redirect("/portal/license-path")

  const session = await ensureIntakeSession(myCase.id)
  const completed = !!session.completed_at

  let sponsorName: string | null = null
  if (!completed) {
    sponsorName = (sp?.sponsor as unknown as { legal_name?: string } | null)?.legal_name ?? null
    if (sp && !sponsorName) sponsorName = "your sponsoring company"
  }

  // V3-P4.4 — carry the eligibility-quiz answers into intake: a brand-new
  // session prefills residence + training status from what the lead already
  // told us, so nobody answers the same question twice.
  let initialAnswers = (session.answers ?? {}) as WizardAnswers
  if (!completed && Object.keys(initialAnswers).length === 0) {
    const supabase0 = await createClient()
    const { data: clientRow } = await supabase0
      .from("clients")
      .select("eligibility")
      .eq("id", myCase.client_id)
      .single()
    const quiz = (clientRow?.eligibility ?? {}) as Record<string, string>
    const prefill: WizardAnswers = {}
    if (quiz.location === "non_resident") prefill.residence = "non_resident"
    else if (quiz.location) prefill.residence = "nyc"
    if (!isPremisesApplication(myCase.application_type as ApplicationType | null)) {
      if (quiz.training === "done") prefill.trainingStatus = "completed"
      else if (quiz.training) prefill.trainingStatus = "planned"
    }
    initialAnswers = prefill
  }
  // ZIP already exists on the applicant record from onboarding. Carry it into
  // the exact address the applicant reviews here, while preserving any explicit
  // intake edit. This avoids asking them twice without making the older client
  // column the only possible source forever.
  initialAnswers = {
    ...initialAnswers,
    ...(guardAccess.guard && !initialAnswers.guardFullName && myCase.client.full_name !== "Armed guard applicant" ? { guardFullName: myCase.client.full_name } : {}),
    ...(myCase.application_type
      ? {
          applicationType: myCase.application_type as ApplicationType,
          licenseType: applicationTypeToLegacyLicenseType(myCase.application_type as ApplicationType),
        }
      : {}),
    legalZip: initialAnswers.legalZip ?? myCase.client.zip ?? undefined,
  }
  if (isPremisesApplication(myCase.application_type as ApplicationType | null)) {
    initialAnswers = {
      ...initialAnswers,
      residence: "nyc",
      trainingStatus: undefined,
      trainingInstructor: undefined,
      trainingDate: undefined,
    }
  } else if (myCase.application_type === "special_carry") {
    initialAnswers = { ...initialAnswers, residence: "non_resident", licenseType: "carry" }
  } else if (myCase.application_type === "concealed_carry") {
    initialAnswers = { ...initialAnswers, residence: "nyc", licenseType: "carry" }
  }

  let disclosures: { id: string; type: string; narrative: string; question_no: number | null }[] = []
  let guard = null
  if (completed) {
    const supabase = await createClient()
    const { data } = await supabase
      .from("disclosures")
      .select("id, type, narrative, question_no")
      .eq("case_id", myCase.id)
      .order("type", { ascending: true })
    disclosures = data ?? []
    // Guard is computed with the service-role client so the pending-requirements
    // count reflects every requirement, matching what generation produced.
    guard = await evaluateSubmissionGuard(createAdminClient(), myCase.id)
  }

  // The applicant's own identity, so the safeguard step can flag "this can't be you"
  // (NYPD step 7). Split the client's full name into first/last for the detector.
  const nameToks = (myCase.client.full_name ?? "").trim().split(/\s+/).filter(Boolean)
  const applicant = {
    firstName: nameToks[0] ?? "",
    lastName: nameToks.length > 1 ? nameToks[nameToks.length - 1] : "",
    email: myCase.client.email ?? "",
    phone: myCase.client.phone ?? "",
  }

  return (
    <div>
      {sponsorName && (
        <div className="mb-5 rounded-lg border border-brass/30 bg-brass/[0.06] p-4">
          <p className="text-sm font-medium text-brass">Let&apos;s start with your interview</p>
          <p className="mt-1 text-sm text-text-mid">
            {sponsorName} is sponsoring your licence and handles the company paperwork. This
            application, though, is yours — only you can answer these questions, so we start here.
            It takes a few minutes and saves as you go.
          </p>
        </div>
      )}
      {guardAccess.guard && !sp && (
        <div className="mb-5 rounded-lg border border-brass/30 bg-brass/[0.06] p-4 text-sm">
          Your personal armed-guard intake can begin now. Our team will confirm the application category and employer paperwork before preparing the final checklist.
        </div>
      )}
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Application intake</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A guided interview that builds your personalized document set. Your
          answers save as you go — you can stop and resume anytime.
        </p>
      </div>
      <IntakeWizard
        caseId={myCase.id}
        isRenewal={!!myCase.is_renewal}
        initialAnswers={initialAnswers}
        initialStep={session.current_step ?? 1}
        completed={completed}
        disclosures={disclosures}
        guard={guard}
        aiEnabled={AI_ENABLED}
        applicant={applicant}
        licenseTrack={(myCase.license_track as string | null) ?? null}
        applicationType={(myCase.application_type as ApplicationType | null) ?? null}
        directGuard={guardAccess.guard}
      />
    </div>
  )
}
