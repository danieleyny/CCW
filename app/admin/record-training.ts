"use server"
import { requireStaff } from "@/lib/auth"
import { logActivity } from "@/lib/activity"
import { createAdminClient } from "@/lib/supabase/admin"
import { maybeAdvanceStage } from "@/lib/cases/advance"
import { staffTraining, trainingDates } from "@/lib/training/record"
import { revalidatePath } from "next/cache"

export async function recordTraining(input: unknown) {
  const { userId } = await requireStaff()
  const parsed = staffTraining.safeParse(input)
  if (!parsed.success) return "Check the date and required fields. Completion cannot be in the future."
  const d = parsed.data
  // Server-only RPC verifies the staff actor and certificate before locking case dates against intake edits.
  const db = createAdminClient()
  const { error } = await db.rpc("save_case_training", {
    p_case:d.caseId, p_actor:userId, p_mode:d.mode, ...trainingDates(d.date),
    p_school:d.mode==="complete"?d.school:null, p_certificate:d.mode==="complete"?d.certificate:null,
  })
  if (error) return "Could not save. Check the date and certificate, then try again."
  const action = "training.staff_"+d.mode
  await logActivity({action,caseId:d.caseId,entity:"case",entityId:d.caseId,detail:{date:d.date}})
  try {
    await maybeAdvanceStage(db,d.caseId,d.mode==="schedule"?"training_scheduled":"training_complete",action)
  } catch {
    return "Training saved. Check the case stage and retry the update."
  } finally {
    revalidatePath("/admin/cases/"+d.caseId)
    revalidatePath("/portal")
  }
  return null
}
