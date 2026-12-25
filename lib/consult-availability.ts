import "server-only"

import { lookAhead, openDays, type OpenDay } from "@/lib/consult-slots"
import { createAdminClient } from "@/lib/supabase/admin"

/** The times still open, after consultations and intro calls already on the calendar. */
export async function loadOpenDays(now = new Date()): Promise<OpenDay[]> {
  const admin = createAdminClient()
  const from = now.toISOString()
  const to = lookAhead(now).toISOString()
  const [consults, intros] = await Promise.all([
    admin.from("appointments").select("scheduled_at").eq("type", "consult").gte("scheduled_at", from).lte("scheduled_at", to),
    admin.from("intro_calls").select("scheduled_at, status").gte("scheduled_at", from).lte("scheduled_at", to),
  ])
  if (consults.error || intros.error) throw new Error("The calendar could not be read")
  const booked = [...(consults.data ?? []), ...(intros.data ?? []).filter((call) => call.status !== "canceled")]
  return openDays(
    now,
    booked.flatMap((call) => (call.scheduled_at ? [new Date(call.scheduled_at)] : []))
  )
}
