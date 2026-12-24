import "server-only"

import { cache } from "react"
import { redirect } from "next/navigation"
import type { CaseStageKey } from "@/config/stages"
import { requireRole, type AuthContext, type UserRole } from "@/lib/auth"
import { getMyCase } from "@/lib/portal"
import { isPortalOpen, paymentHome } from "@/lib/portal/payment-lock"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

/**
 * Has this case earned its way into the portal? A failed read throws: telling a
 * paying client to pay again is worse than an error page they can retry.
 */
export const portalOpen = cache(async (caseId: string, stage: string): Promise<boolean> => {
  const db = await createClient()
  const [paid, sponsorship, guard] = await Promise.all([
    db.from("payments").select("id").eq("case_id", caseId).eq("status", "paid").limit(1),
    db.from("case_sponsorships").select("id").eq("case_id", caseId).is("revoked_at", null).limit(1),
    db.from("armed_guard_enrollments").select("id").eq("case_id", caseId).limit(1),
  ])
  const failed = paid.error ?? sponsorship.error ?? guard.error
  if (failed) throw new Error(`Could not check portal access: ${failed.message}`)
  // Armed guard cases have their own checkout and lock (lib/armed-guard/access).
  if (guard.data?.length) return true

  const facts = {
    paid: !!paid.data?.length,
    sponsored: !!sponsorship.data?.length,
    attorneyReview: false,
    stage: stage as CaseStageKey,
  }
  if (isPortalOpen(facts)) return true

  // Service-role justified: activity_log is staff-read under RLS, and this reads
  // one flag on the applicant's own case.
  const review = await createAdminClient()
    .from("activity_log")
    .select("id")
    .eq("case_id", caseId)
    .eq("action", "intake.attorney_review_required")
    .limit(1)
  if (review.error) throw new Error(`Could not check portal access: ${review.error.message}`)
  return isPortalOpen({ ...facts, attorneyReview: !!review.data?.length })
})

/**
 * Use in place of requireRole(["client"]) on every portal page, action and
 * download that comes with the paid service. The layout alone is not enough: Next
 * keeps it between pages, and actions and downloads never run it.
 */
export async function requirePaidPortal(roles: UserRole[] = ["client"]): Promise<AuthContext> {
  const auth = await requireRole(roles)
  if (auth.profile.role !== "client") return auth
  const myCase = await getMyCase()
  if (myCase && !(await portalOpen(myCase.id, myCase.stage))) redirect(paymentHome(myCase.application_type))
  return auth
}
