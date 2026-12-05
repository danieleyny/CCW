import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { materializeCaseRequirements, materializeSponsorPacket, type MaterializeResult } from "@/lib/requirements/materialize"
import { toGeneratorAnswers, eligibilityGate, type WizardAnswers } from "@/lib/intake/answers"
import { loadConditionSources, deriveConditionFlags } from "@/lib/requirements/conditions"
import { resolveArmedTrack } from "@/lib/requirements/track"
import {
  applicationTypeToLegacyLicenseType,
  type ApplicationType,
} from "@/lib/application-types"

type DB = SupabaseClient<Database>

/**
 * Re-run the requirement generator for an EXISTING case, exactly as intake did the
 * first time — so a case that predates newly-added registry rows, OR a concierge
 * case that never filled the wizard, picks up every rule it should. ADDITIVE and
 * idempotent: materializeCaseRequirements inserts missing rows and flips pending/na
 * to match applicability, but leaves satisfied/rejected rows (evidence already
 * bound) untouched. Use it after any requirements migration AND on every disclosure
 * save (a "yes" must spawn the addendum/arrest requirements in the same request).
 *
 * Returns null only when the case itself is missing.
 */
export async function rematerializeCase(admin: DB, caseId: string): Promise<MaterializeResult | null> {
  const [{ data: kase }, { data: intakeRow }, { data: sp }, sources] = await Promise.all([
    admin
      .from("cases")
      .select("is_renewal, license_track, service_mode, application_type")
      .eq("id", caseId)
      .maybeSingle(),
    admin.from("intake_sessions").select("answers").eq("case_id", caseId).maybeSingle(),
    admin.from("case_sponsorships").select("id").eq("case_id", caseId).is("revoked_at", null).limit(1).maybeSingle(),
    loadConditionSources(admin, caseId),
  ])
  if (!kase) return null

  const rawAnswers = (intakeRow?.answers ?? null) as WizardAnswers | null
  // A concierge case has no wizard, so synthesize the minimum the generator needs —
  // the track is carry unless the case is explicitly premises. Conditional rules no
  // longer depend on the wizard; they come from the canonical stores below.
  const hasIntake = !!rawAnswers && Object.keys(rawAnswers).length > 0
  const applicationType = kase.application_type as ApplicationType | null
  const answers: WizardAnswers = hasIntake
    ? {
        ...rawAnswers!,
        ...(applicationType
          ? {
              applicationType,
              licenseType: applicationTypeToLegacyLicenseType(applicationType),
            }
          : {}),
      }
    : applicationType
      ? {
          applicationType,
          licenseType: applicationTypeToLegacyLicenseType(applicationType),
          residence: applicationType === "special_carry" ? "non_resident" : "nyc",
        }
      : ({ licenseType: "carry" } as WizardAnswers)

  const { flags, source } = deriveConditionFlags(rawAnswers, sources)
  console.log(`[rematerialize] case ${caseId} conditions:`, { ...flags, _sources: source, hasIntake })

  const jurisdictionKey =
    applicationType === "special_carry" || applicationType === "special_carry_guard"
      ? "special_carry"
      : eligibilityGate(answers).jurisdiction
  const isSponsored = !!sp
  const armed = isSponsored && hasIntake ? resolveArmedTrack(answers) : null

  // A self-funded guard without an employer binding must not accidentally
  // receive the ordinary concealed-carry checklist via a staff refresh.
  const isGuardCase = ["sponsored_unresolved", "carry_guard", "special_carry_guard"].includes(kase.license_track ?? "")
  if (isGuardCase && (!isSponsored || !hasIntake)) {
    if (isSponsored) await materializeSponsorPacket(admin, caseId)
    return { inserted: 0, updated: 0, applicable: 0, total: 0 }
  }
  if (isGuardCase && isSponsored) {
    const direct = await admin.from("armed_guard_enrollments").select("id").eq("case_id", caseId).maybeSingle()
    if (direct.error) throw direct.error
    if (direct.data && (answers.otherPistolLicense === undefined || !answers.residence || (answers.residence === "non_resident" && !answers.legalState?.trim()))) {
      await materializeSponsorPacket(admin, caseId)
      return { inserted: 0, updated: 0, applicable: 0, total: 0 }
    }
  }

  // A sponsored case whose armed category is unresolved seeds only the company
  // packet (mirrors lib/intake/process) — never the applicant's NYPD set.
  if (isSponsored && armed && !armed.isArmedGuard) {
    await materializeSponsorPacket(admin, caseId)
    return { inserted: 0, updated: 0, applicable: 0, total: 0 }
  }

  const result = await materializeCaseRequirements(
    admin,
    caseId,
    jurisdictionKey,
    toGeneratorAnswers(answers, {
      isRenewal: !!kase.is_renewal,
      jurisdictionKey,
      armed: armed ?? undefined,
      conditions: flags,
    })
  )
  if (isSponsored) await materializeSponsorPacket(admin, caseId)
  return result
}
