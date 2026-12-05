/**
 * CONCIERGE QA Phase 1 — which case_requirements a reviewed document resolves.
 *
 * A smart upload (e.g. a U.S. passport) binds its document_id across every
 * requirement its kind covers at UPLOAD time (IDN-01/02/03), leaving them pending
 * because satisfaction is a review decision. At REVIEW time we must act on that
 * whole set, not just the document's own req_code — otherwise the siblings strand
 * unsatisfied forever and the case can never pass the CP-5 gate.
 *
 * The set is: every requirement already BOUND to this document (the fan-out) UNION
 * the target req_code resolution (doc.req_code, else a documentType fallback — for
 * legacy docs and uploads that never went through a smart kind). Never widened
 * beyond what the upload bound; the smart-document map stays the source of truth
 * for which codes a kind may cover. 'na' rows are skipped.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { actionFor } from "@/lib/requirements/actions"

export interface ReviewReqRow {
  id: string
  status: string
  req_code: string
}

export function resolveReviewTargets(
  boundReqs: ReviewReqRow[],
  targetReqs: ReviewReqRow[]
): ReviewReqRow[] {
  const byId = new Map<string, ReviewReqRow>()
  for (const r of [...boundReqs, ...targetReqs]) byId.set(r.id, r)
  return [...byId.values()].filter((r) => r.status !== "na")
}

/** An untagged upload is applicant-owned supporting evidence, not a sponsor
 * submission. Filter both existing bindings and the legacy type fallback by
 * party so staff review cannot accidentally expose it to a sponsor. */
export async function findDocumentReviewTargets(
  db: SupabaseClient<Database>,
  input: { caseId: string; documentId: string; reqCode: string | null; type: Database["public"]["Enums"]["document_type"] },
): Promise<ReviewReqRow[]> {
  let boundQuery = db.from("case_requirements").select("id, status, req_code, requirements!inner(party)")
    .eq("case_id", input.caseId).eq("document_id", input.documentId)
  if (!input.reqCode) boundQuery = boundQuery.eq("requirements.party", "applicant")
  const bound = await boundQuery
  if (bound.error) throw bound.error

  let targetCode = input.reqCode
  if (!targetCode) {
    const candidates = await db.from("case_requirements").select("req_code, requirements!inner(party)")
      .eq("case_id", input.caseId).eq("requirements.party", "applicant")
    if (candidates.error) throw candidates.error
    targetCode = (candidates.data ?? []).find((row) => actionFor(row.req_code)?.documentType === input.type)?.req_code ?? null
  }
  const target = targetCode
    ? await db.from("case_requirements").select("id, status, req_code").eq("case_id", input.caseId).eq("req_code", targetCode)
    : { data: [] as ReviewReqRow[], error: null }
  if (target.error) throw target.error
  return resolveReviewTargets(bound.data ?? [], target.data ?? [])
}
