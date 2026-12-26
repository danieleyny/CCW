import "server-only"

import { cookies } from "next/headers"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { credited, FOUND_COOKIE, parseFound, type Found } from "@/lib/lead-source"

/** How the person making this request found us, if we know. */
export async function readFound(): Promise<Found | null> {
  try {
    return parseFound((await cookies()).get(FOUND_COOKIE)?.value)
  } catch {
    // Not inside a visitor's request.
    return null
  }
}

/**
 * Save it with the client's history. `returning` marks someone who was already
 * in the system, so a later visit never takes the credit for the first one.
 * Never throws: losing this must not lose the lead.
 */
export async function recordFound(
  admin: SupabaseClient<Database>,
  value: Found | null,
  who: { clientId: string; caseId: string | null; via: string; returning?: boolean }
): Promise<void> {
  if (!value) return
  try {
    const { error } = await admin.from("activity_log").insert({
      client_id: who.clientId,
      case_id: who.caseId,
      action: "lead.source",
      entity: "client",
      entity_id: who.clientId,
      detail: { ...credited(value), first: value.first, last: value.last, via: who.via, returning: who.returning ?? false } as never,
    })
    if (error) console.error("[lead-source] not saved", { code: error.code })
  } catch {
    console.error("[lead-source] not saved")
  }
}
