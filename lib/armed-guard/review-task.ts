import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"

export const GUARD_INTAKE_REVIEW_TASK = "Review armed guard intake and employer"

/** Called with the service client after the applicant's ownership and paid access
 * have been checked. Never contacts the employer or grants anyone account access. */
export async function ensureGuardIntakeReviewTask(db: SupabaseClient<Database>, caseId: string) {
  const existing = await db.from("tasks").select("id").eq("case_id", caseId)
    .eq("title", GUARD_INTAKE_REVIEW_TASK).in("status", ["open", "in_progress"]).limit(1).maybeSingle()
  if (existing.error) throw existing.error
  if (existing.data) return
  const created = await db.from("tasks").insert({
    case_id: caseId,
    title: GUARD_INTAKE_REVIEW_TASK,
    description: "Review the applicant's intake, employer support, identity and application category. Link a confirmed employer only when appropriate, prepare the guard checklist, and verify the applicable requirements have completed legal review. Do not contact an employer or share private information without the required authorization.",
    status: "open",
    priority: 1,
  })
  if (created.error) throw created.error
}
