import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { ensureClientCaseForProfile } from "@/lib/onboarding"

/** Provision only the signed-in profile's own case, never an email-matched lead. */
export async function provisionDirectGuard(profileId: string, email: string) {
  // This service role is needed to create a client, case and pending payment for
  // the authenticated profile. The RPC checks case ownership and existing work.
  const admin = createAdminClient()
  const { caseId } = await ensureClientCaseForProfile(admin, {
    profileId, email, fullName: "Armed guard applicant", brand: "gln", skipLeadClaim: true,
  })
  const { error } = await admin.rpc("create_guard_enrollment", {
    p_profile_id: profileId, p_case_id: caseId, p_employer_name: null,
    p_residence: null, p_employer_support: "unsure",
    p_guard_registration: "unsure", p_pistol_license: "unsure",
  })
  if (error) throw new Error("Guard enrollment could not be prepared")
}
