import "server-only"

import { createClient } from "@/lib/supabase/server"

/**
 * The signed-in client's active case + client record. RLS guarantees a client
 * only ever sees their own row, so we just take the first. Returns null if the
 * client has no case yet (freshly created lead with no case, etc.).
 */
export async function getMyCase() {
  const supabase = await createClient()

  // A4e — bind to THIS login's applicant record explicitly, not RLS alone: a
  // shared device or a future multi-client account must never surface someone
  // else's case just because it sorted first.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data: mine } = await supabase.from("clients").select("id").eq("profile_id", user.id)
  const clientIds = (mine ?? []).map((c) => c.id)
  if (clientIds.length === 0) return null

  const { data } = await supabase
    .from("cases")
    .select(
      "id, stage, status, service_mode, brand, brand_origin, calendly_token, nypd_app_ref, target_file_date, license_expires_on, is_renewal, license_track, application_type, application_type_selected_at, client_id, clients(id, full_name, email, phone, borough, zip, track)"
    )
    .in("client_id", clientIds)
    // Deterministic "current case": newest, tie-broken by id, so this and
    // provisioning (lib/onboarding.ts) always agree on the same canonical case.
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!data) return null
  const client = data.clients as unknown as {
    id: string
    full_name: string
    email: string | null
    phone: string | null
    borough: string | null
    zip: string | null
    track: string
  }
  return { ...data, client }
}

export type MyCase = NonNullable<Awaited<ReturnType<typeof getMyCase>>>

export async function getTrainingState(caseId:string) {
  const db = await createClient()
  const {data,error} = await db.from("cases").select("training_completed_on,training_scheduled_on,training_expires_on").eq("id",caseId).single()
  if(error) return {status:"unknown",date:null}
  if(data.training_completed_on && data.training_expires_on && data.training_expires_on >= new Date().toISOString().slice(0,10)) return {status:"complete",date:data.training_completed_on}
  if(data.training_scheduled_on) return {status:"scheduled",date:data.training_scheduled_on}
  return {status:data.training_completed_on?"expired":"none",date:null}
}
