import { describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { ensureGuardIntakeReviewTask, GUARD_INTAKE_REVIEW_TASK } from "@/lib/armed-guard/review-task"

function taskDb(existing: unknown, lookupError: unknown = null, insertError: unknown = null) {
  const insert = vi.fn(async (task: { description: string }) => ({ error: insertError, task }))
  const chain: Record<string, unknown> = { insert }
  for (const method of ["select", "eq", "in", "limit"]) chain[method] = () => chain
  chain.maybeSingle = async () => ({ data: existing, error: lookupError })
  const db = { from: () => chain } as unknown as SupabaseClient<Database>
  return { db, insert }
}

describe("guard intake review task", () => {
  it("queues an actionable staff review without sharing with the employer", async () => {
    const { db, insert } = taskDb(null)
    await ensureGuardIntakeReviewTask(db, "case")
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ case_id: "case", title: GUARD_INTAKE_REVIEW_TASK, status: "open" }))
    expect(insert.mock.calls[0]?.[0].description).toContain("Do not contact an employer")
  })
  it("does not duplicate an outstanding review", async () => {
    const { db, insert } = taskDb({ id: "existing" })
    await ensureGuardIntakeReviewTask(db, "case")
    expect(insert).not.toHaveBeenCalled()
  })
  it("surfaces a database failure instead of pretending review was queued", async () => {
    const { db } = taskDb(null, null, new Error("unavailable"))
    await expect(ensureGuardIntakeReviewTask(db, "case")).rejects.toThrow("unavailable")
  })
})
