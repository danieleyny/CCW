"use server"

import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

/**
 * Bind the signed-in rep to their sponsorship via the SECURITY DEFINER RPC, then
 * route into the sponsor surface. The RPC checks the pre-provisioned sponsor role,
 * company and invited email, then returns the case id. Convenience, not security:
 * every downstream read is RLS/view-scoped regardless of how the visitor arrived.
 */
export async function acceptSponsorInvite(token: string): Promise<{ error?: string }> {
  const { profile } = await requireUser()
  if (profile.role !== "sponsor") {
    return { error: "Please sign in using the representative account named in your invitation." }
  }
  const db = await createClient()
  const { data: caseId, error } = await db.rpc("sponsor_accept_invite", { p_token: token })
  if (error || !caseId) return { error: "This invitation is no longer valid." }
  redirect(`/sponsor/${caseId}`)
}
