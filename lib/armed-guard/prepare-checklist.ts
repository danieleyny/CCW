import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import type { WizardAnswers } from "@/lib/intake/answers"
import { resolveArmedTrack } from "@/lib/requirements/track"
import { rematerializeCase } from "@/lib/requirements/rematerialize"

/** Called only after staff links a real employer to a self-funded guard case.
 * Never fabricate a sponsor or classify from incomplete answers. The existing
 * additive requirements writer preserves reviewed documents and decisions. */
export async function prepareGuardChecklist(db: SupabaseClient<Database>, caseId: string) {
  const [caseResult, sessionResult, sponsorResult] = await Promise.all([
    db.from("cases").select("license_track").eq("id", caseId).maybeSingle(),
    db.from("intake_sessions").select("answers, completed_at").eq("case_id", caseId).maybeSingle(),
    db.from("case_sponsorships").select("id").eq("case_id", caseId).is("revoked_at", null).limit(1).maybeSingle(),
  ])
  if (caseResult.error || sessionResult.error || sponsorResult.error || !caseResult.data) return { error: "Couldn't verify the case, intake, and employer. Please try again." }
  if (!sponsorResult.data) return { error: "Link the employer sponsorship before preparing the guard checklist." }
  if (!sessionResult.data?.completed_at) return { error: "The applicant must complete intake before the checklist can be prepared." }
  if (caseResult.data.license_track !== "sponsored_unresolved") return { error: "The case category is already set. Review it before making changes." }
  const answers = (sessionResult.data.answers ?? {}) as WizardAnswers
  if (!answers.residence || (answers.residence === "non_resident" && !answers.legalState?.trim()) || answers.otherPistolLicense === undefined) {
    return { error: "Ask the applicant to review intake and answer residence, address state, and whether they hold another pistol license." }
  }
  const track = resolveArmedTrack(answers)
  if (!track.isArmedGuard || (track.track !== "carry_guard" && track.track !== "special_carry_guard")) return { error: "The application category still needs staff review; the answers do not resolve it." }
  const result = await rematerializeCase(db, caseId)
  if (!result || result.applicable === 0) return { error: "No application requirements were generated. Keep the case in review and check the requirements registry." }
  const updated = await db.from("cases").update({ license_track: track.track, application_type: track.track }).eq("id", caseId).eq("license_track", "sponsored_unresolved").select("id").maybeSingle()
  if (updated.error || !updated.data) return { error: "The case changed while preparing the checklist. Review it before continuing." }
  return { ok: true as const, track: track.track }
}
