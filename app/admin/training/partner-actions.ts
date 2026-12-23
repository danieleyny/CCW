"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { logActivity } from "@/lib/activity"
import { requireAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"

const input = z.object({
  id: z.string().uuid(),
  status: z.enum(["new", "introduced", "booked", "closed"]).optional(),
  notes: z.string().trim().max(2000).optional(),
})

export async function updatePartnerLead(raw: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin()
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: "Check the request details." }
  const { id, status, notes } = parsed.data
  const db = await createClient()
  const { data, error } = await db
    .from("training_partner_leads")
    .update({
      ...(status === undefined ? {} : { status }),
      ...(notes === undefined ? {} : { staff_notes: notes }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id")
    .maybeSingle()
  if (error || !data) return { ok: false, error: "The request wasn’t updated. Nothing was changed." }
  await logActivity({
    action: "training.partner_request_updated",
    entity: "training_partner_lead",
    entityId: id,
    detail: { ...(status ? { status } : {}), notes_changed: notes !== undefined },
  })
  // The menu count changes too, so refresh the whole staff shell.
  revalidatePath("/admin", "layout")
  return { ok: true }
}
