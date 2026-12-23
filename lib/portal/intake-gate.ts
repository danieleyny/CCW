import "server-only"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import type { MyCase } from "@/lib/portal"
import type { CaseStageKey } from "@/config/stages"
import { guardCaseAccess } from "@/lib/armed-guard/access"

/**
 * Soft onboarding gate. A brand-new applicant is carried straight to the ONE
 * decision that shapes everything — the path fork — and then, for Self-Guided
 * only, into intake. A GENTLE nudge, not a trap:
 *
 *  - Fires only on EARLY-stage cases that haven't finished onboarding. Once a
 *    path is chosen (concierge) or intake is done, it never fires again.
 *  - Not yet forked → /portal/choose-path (the fork is the first thing they see).
 *  - Self-Guided, intake incomplete → /portal/intake.
 *  - FULL CONCIERGE → never forced into intake: we fill it out on their behalf,
 *    so a concierge applicant goes straight to their dashboard.
 *  - Account-safety pages (the fork, intake, profile, privacy) always reachable;
 *    an attorney-review case is never trapped.
 *
 * Returns the path to redirect to, or null to let the request through.
 */

// Stages where the applicant hasn't meaningfully started yet. Completing intake
// advances past `lead`, so a case still at `lead` is the "just signed up" case.
const EARLY_STAGES: CaseStageKey[] = ["lead"]

// Never gate these — the fork + intake are destinations, and details/profile/privacy
// are account-data pages that must always be reachable (a new applicant may open
// "Your details" to enter their facts before, or instead of stepping through, intake).
const EXEMPT_PREFIXES = [
  "/portal/armed-guard",
  "/portal/license-path",
  "/portal/choose-path",
  "/portal/intake",
  "/portal/details",
  "/portal/profile",
  "/portal/privacy",
]

/** Shared checklist roster links are safe for a paid guard after their intake.
 * Other standard-portal destinations remain closed until reviewed for this path. */
export function guardChecklistDestination(pathname: string): boolean {
  return pathname === "/portal/people" || pathname.startsWith("/portal/people/")
}

/** Pure routing decision — the DB reads live in resolveOnboardingRedirect. */
export function decideOnboardingRedirect(input: {
  pathname: string
  serviceMode: string | null
  applicationType: string | null
  stage: CaseStageKey
  intakeCompleted: boolean
  hasAttorneyReview: boolean
  /** A non-revoked sponsorship on this case. Sponsored cases require the applicant's
   *  OWN intake even under concierge — the sponsor can't supply identity/disclosures
   *  (the firewall), so "we fill it for you" does not apply. */
  isSponsored?: boolean
}): string | null {
  const { pathname, serviceMode, applicationType, stage, intakeCompleted, hasAttorneyReview, isSponsored } = input
  if (EXEMPT_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null
  // Never trap an attorney-review case.
  if (hasAttorneyReview) return null
  // A SPONSORED case ALWAYS does its own intake first, regardless of service mode or
  // stage — the sponsor cannot supply the applicant's identity or disclosures. Nudge
  // until intake is complete, then let them through.
  if (isSponsored) return intakeCompleted ? null : "/portal/intake"
  // Do not yank legacy cases already in motion into a new classification screen.
  // Staff can classify those deliberately; this gate is only for brand-new work.
  if (!EARLY_STAGES.includes(stage)) return null
  // A self-serve applicant must identify the NYPD application category before
  // choosing how much service they want. Never default this legal decision.
  if (!applicationType) return "/portal/license-path"
  // Non-sponsored Concierge never does intake — we fill it out for them.
  if (serviceMode === "concierge") return null
  if (intakeCompleted) return null
  // Not yet forked → the fork is the first thing. Self-Guided → intake.
  return serviceMode ? "/portal/intake" : "/portal/choose-path"
}

export async function resolveOnboardingRedirect(
  pathname: string,
  myCase: MyCase,
  returningFromCheckout = false
): Promise<string | null> {
  if (!pathname.startsWith("/portal/armed-guard") && !pathname.startsWith("/portal/profile") && !pathname.startsWith("/portal/privacy") && !pathname.startsWith("/portal/messages")) {
    const access = await guardCaseAccess(myCase.id)
    if (access.guard && !access.allowed) return "/portal/armed-guard"
    // Consent and revocation must remain reachable from the guard workspace.
    // The sponsor page has its own applicant ownership and consent checks.
    if (access.guard && access.allowed && (pathname === "/portal/sponsor" || pathname.startsWith("/portal/sponsor/"))) return null
    // A paid self-funded guard must enter their own guard intake, even before
    // the employer has been connected. Do not route them to the CCW selector.
    if (access.guard && access.allowed && pathname !== "/portal/intake" && !pathname.startsWith("/portal/intake/")) {
      const db = await createClient()
      const { data: intake } = await db.from("intake_sessions").select("completed_at").eq("case_id", myCase.id).maybeSingle()
      if (!intake?.completed_at) return "/portal/intake"
      if (guardChecklistDestination(pathname)) return null
      // Guard-specific document and checklist pages have not yet been walked;
      // keep applicants on their own workspace rather than silently showing the
      // regular concealed-carry portal. Messaging stays available.
      if (!pathname.startsWith("/portal/messages")) return "/portal/armed-guard"
      return null
    }
  }
  // Cheap, pure short-circuit first.
  if (EXEMPT_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null

  // Is this a sponsored case? A non-revoked sponsorship makes intake a hard
  // prerequisite (see decideOnboardingRedirect), overriding the concierge skip.
  const admin = createAdminClient()
  const { data: sponsorship } = await admin
    .from("case_sponsorships")
    .select("id")
    .eq("case_id", myCase.id)
    .is("revoked_at", null)
    .limit(1)
    .maybeSingle()
  const isSponsored = !!sponsorship

  // When NOT sponsored we can still short-circuit cheaply for concierge / advanced
  // cases before touching intake_sessions.
  if (!isSponsored) {
    if(myCase.brand==="gln" && pathname==="/portal/enroll") {
      return myCase.application_type ? null : "/portal/license-path?package=full_concierge"
    }
    if(myCase.brand==="gln" && pathname==="/portal" && returningFromCheckout) return null
    if (myCase.service_mode === "concierge" && myCase.application_type) return null
    if (!EARLY_STAGES.includes(myCase.stage as CaseStageKey)) return null
  }

  const supabase = await createClient()
  const { data: session } = await supabase
    .from("intake_sessions")
    .select("completed_at")
    .eq("case_id", myCase.id)
    .maybeSingle()

  // Attorney-review track: don't trap them (activity_log is staff-read RLS, so
  // this routing check reads the applicant's own case via the service role).
  const { data: review } = await admin
    .from("activity_log")
    .select("id")
    .eq("case_id", myCase.id)
    .eq("action", "intake.attorney_review_required")
    .limit(1)
    .maybeSingle()

  return decideOnboardingRedirect({
    pathname,
    serviceMode: myCase.service_mode ?? null,
    applicationType: myCase.application_type ?? null,
    stage: myCase.stage as CaseStageKey,
    intakeCompleted: !!session?.completed_at,
    hasAttorneyReview: !!review,
    isSponsored,
  })
}
