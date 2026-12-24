import { stageIndex, type CaseStageKey } from "@/config/stages"

/**
 * Pay first. Until the service fee is in, an applicant sees the payment page and
 * the choices that lead up to it, and nothing else in the portal.
 *
 * Pure decisions only; the reads live in lib/portal/paid-gate.ts.
 */

/** Everything someone can reach before paying. */
const BEFORE_PAYING = [
  "/portal/license-path", // which license
  "/portal/choose-path", // which service, where a brand sells more than one
  "/portal/enroll", // the payment page
  "/portal/payments", // an invoice our team sent for this case
  "/portal/armed-guard", // has its own checkout and its own lock
]

export interface LockFacts {
  /** Any paid payment on the case: card, invoice, recorded offline, or a waived fee. */
  paid: boolean
  /** An employer is covering the case, so the applicant never owes a fee. */
  sponsored: boolean
  /** We refuse payment during attorney review, so it can't be a condition of entry. */
  attorneyReview: boolean
  stage: CaseStageKey
}

export function isPortalOpen({ paid, sponsored, attorneyReview, stage }: LockFacts): boolean {
  if (paid || sponsored || attorneyReview) return true
  // "Signed Up & Paid" or later means staff let this case through, or it was
  // already in progress before the lock existed. Never shut those people out.
  return stageIndex(stage) >= stageIndex("signed_up_paid")
}

/** Where a locked applicant belongs: the license choice first, then payment. */
export function paymentHome(applicationType: string | null): string {
  return applicationType ? "/portal/enroll" : "/portal/license-path"
}

/** The redirect for a locked applicant asking for `pathname`, or null to let it through. */
export function lockedRedirect(pathname: string, applicationType: string | null): string | null {
  const home = paymentHome(applicationType)
  if (!applicationType && (pathname === "/portal/enroll" || pathname === "/portal/choose-path")) return home
  return BEFORE_PAYING.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? null : home
}
