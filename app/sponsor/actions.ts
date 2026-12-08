"use server"

import { revalidatePath } from "next/cache"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadSponsorCase } from "@/lib/sponsor/queries"
import { fillTemplate } from "@/lib/forms/fill"
import { sniffFileType } from "@/lib/files/magic"

/**
 * Sponsor write paths. A sponsor has NO direct table grants — every mutation runs
 * here, authorized by the sponsor_* view / RPC (the caller's own client) and then
 * executed with the admin client. Three hard limits are structural, not UI:
 *   • no signature path exists here (the DB trigger guard_signature_signer blocks
 *     any non-'applicant' signer regardless);
 *   • the sponsor may write only their OWN packet (party='sponsor') — never author
 *     the applicant's answers or documents;
 *   • no stage / "mark ready" control is exposed.
 */

const sanitize = (name: string) =>
  name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "_").slice(-120) || "upload"

/** Sponsors cannot insert case-scoped activity through case_visible: that policy
 * intentionally denies them direct case access. Recheck their consented, bound
 * sponsorship with their own RLS-scoped client before writing only these
 * server-selected audit events. Never accept the actor from the browser. */
async function logSponsorCaseActivity(input: {
  action: "sponsor.document_uploaded" | "sponsor.company_form_prefilled" | "sponsor.company_profile_saved"
  caseId: string
  entity: "case" | "document"
  entityId: string
  reqCode?: string
}): Promise<void> {
  try {
    const { userId } = await requireRole(["sponsor"])
    if (!await loadSponsorCase(input.caseId)) {
      console.error("[sponsor activity] access no longer available")
      return
    }
    // Service role is necessary only for this append: sponsors have no direct
    // case grant. Scope and actor were verified above with the caller's session.
    const admin = createAdminClient()
    const { error } = await admin.from("activity_log").insert({
      actor: userId,
      action: input.action,
      case_id: input.caseId,
      entity: input.entity,
      entity_id: input.entityId,
      detail: input.reqCode ? { req_code: input.reqCode } : {},
    })
    if (error) console.error("[sponsor activity] failed to log", { code: error.code })
  } catch (error) {
    console.error("[sponsor activity] failed to log", { kind: error instanceof Error ? error.name : "unknown" })
  }
}

/** Open a full-scope applicant document: the RPC checks access AND logs the read. */
export async function openSponsorDocument(documentId: string): Promise<{ url?: string; error?: string }> {
  await requireRole(["sponsor"])
  const db = await createClient()
  const { data: allowed, error } = await db.rpc("sponsor_open_document", { p_document_id: documentId })
  if (error || !allowed) return { error: "You don't have access to that document." }

  // The view/RPC deliberately omit file_path; mint the short-lived URL server-side.
  const admin = createAdminClient()
  const { data: doc } = await admin.from("documents").select("file_path").eq("id", documentId).maybeSingle()
  if (!doc?.file_path) return { error: "File unavailable." }
  const { data: signed } = await admin.storage.from("documents").createSignedUrl(doc.file_path, 300)
  if (!signed?.signedUrl) return { error: "Couldn't open the document." }
  return { url: signed.signedUrl }
}

/** Upload one company-packet (party='sponsor') document. */
export async function uploadSponsorDocument(formData: FormData): Promise<{ ok?: true; error?: string }> {
  const { userId } = await requireRole(["sponsor"])
  const caseId = String(formData.get("caseId") ?? "")
  const reqCode = String(formData.get("reqCode") ?? "")
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." }
  if (file.size > 25 * 1024 * 1024) return { error: "That file is larger than 25 MB." }

  // Authorize via the view (active + consented + non-revoked binding for this rep).
  const scope = await loadSponsorCase(caseId)
  if (!scope) return { error: "You don't have access to this case." }

  const admin = createAdminClient()
  const { data: req } = await admin
    .from("case_requirements")
    .select("id, requirement:requirements!inner(party, document_type)")
    .eq("case_id", caseId)
    .eq("req_code", reqCode)
    .maybeSingle()
  const requirement = req?.requirement as unknown as { party: string; document_type: string | null } | null
  if (!req) return { error: "That requirement isn't on this case." }
  if (!requirement?.document_type) return { error: "This item is completed as a form, not an upload." }
  // The sponsor uploads ONLY their own company packet (party='sponsor'), at any scope.
  // A sponsor never touches the applicant's own paperwork — that's the applicant's file
  // (P0.1). This mirrors the party_scope() read boundary on the write side; scope no
  // longer widens what the sponsor can reach.
  if (requirement.party !== "sponsor") {
    return { error: "Your access is limited to your company packet." }
  }

  const { data: kase } = await admin.from("cases").select("client_id").eq("id", caseId).maybeSingle()
  if (!kase?.client_id) return { error: "Case not found." }

  const documentId = crypto.randomUUID()
  const path = `clients/${kase.client_id}/${documentId}/${sanitize(file.name)}`
  const bytes = new Uint8Array(await file.arrayBuffer())
  const sniffed = sniffFileType(bytes)
  if (!sniffed) return { error: "Please upload a valid PDF or supported image." }
  const { error: upErr } = await admin.storage
    .from("documents")
    .upload(path, bytes, { contentType: sniffed.contentType, upsert: false })
  if (upErr) return { error: "Upload failed — please try again." }

  const { count } = await admin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("case_id", caseId)
    .eq("type", requirement.document_type as never)
  const { error: insErr } = await admin.from("documents").insert({
    id: documentId,
    case_id: caseId,
    client_id: kase.client_id,
    type: requirement.document_type as never,
    status: "pending",
    file_path: path,
    file_name: sanitize(file.name),
    req_code: reqCode,
    version: (count ?? 0) + 1,
  })
  if (insErr) {
    console.error("[sponsor upload] document record failed", insErr.code)
    await admin.storage.from("documents").remove([path])
    return { error: "Couldn't record the upload." }
  }
  const attached = await admin.from("case_requirements").update({ document_id: documentId }).eq("id", req.id).select("id").maybeSingle()
  if (attached.error || !attached.data) {
    console.error("[sponsor upload] requirement binding failed", attached.error?.code)
    await admin.from("documents").delete().eq("id", documentId)
    await admin.storage.from("documents").remove([path])
    return { error: "Couldn't attach the upload to the company packet. Please try again." }
  }

  // Audit: the sponsor uploaded to the applicant's case.
  await admin.from("document_access_log").insert({
    document_id: documentId,
    case_id: caseId,
    viewer_profile_id: userId,
    viewer_role: "sponsor",
    req_code: reqCode,
    action: "upload",
  })
  await logSponsorCaseActivity({
    action: "sponsor.document_uploaded",
    caseId,
    entity: "document",
    entityId: documentId,
    reqCode,
  })

  revalidatePath(`/sponsor/${caseId}`)
  return { ok: true }
}

/**
 * SPN-01 — produce the OFFICIAL company pistol-licence form pre-filled with the
 * company licence/custodian (from the sponsors record). The applicant's personal
 * fields are deliberately blank. The company completes its fields and
 * the four notarised signatures on the real form, then uploads it. This is a
 * download helper, not the satisfying document.
 */
export async function prepareSponsorForm(caseId: string): Promise<{ url?: string; error?: string }> {
  await requireRole(["sponsor"])
  const scope = await loadSponsorCase(caseId)
  if (!scope) return { error: "You don't have access to this case." }

  const admin = createAdminClient()
  const { data: kase } = await admin.from("cases").select("client_id").eq("id", caseId).maybeSingle()
  if (!kase?.client_id) return { error: "Case not found." }

  // Only company data is needed here: applicant identity, address, date of birth,
  // SSN and intake answers must not be included in the employer's copy.
  const { data: company, error: companyError } = await admin.from("sponsors")
    .select("legal_name, agency_license_number, agency_license_expires, custodian_name, custodian_license_number, business_street, business_city, business_state, business_zip, business_phone, business_type")
    .eq("id", scope.sponsor_id).maybeSingle()
  if (companyError || !company) return { error: "Couldn't load the company profile." }
  // The business address is one field on the form; the company profile stores it as
  // street/city/state/ZIP. Compose it (empty if the profile isn't filled — which the
  // guard below then catches).
  const businessAddress = [
    company.business_street,
    company.business_city,
    [company.business_state, company.business_zip].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ")
  const filled = await fillTemplate("nypd_company_application", {
    companyName: company.legal_name,
    wgpLicenseType: "Watch, Guard or Patrol Agency",
    wgpLicenseNumber: company.agency_license_number,
    wgpExpire: company.agency_license_expires,
    custodian: company.custodian_name,
    custodianLicenseNo: company.custodian_license_number,
    businessAddress,
    businessPhone: company.business_phone,
    businessType: company.business_type,
  })

  // READINESS GUARD — never generate the official company form with an empty licence
  // or custodian block. Report exactly what's missing, split by whose it is: the
  // company blocks are the rep's own profile; the applicant blocks fill once the
  // applicant finishes intake (the rep can't type them).
  if (filled.missingRequired.length) {
    const COMPANY_LABELS: Record<string, string> = {
      "Name of Company Seeking Permit for Applicant": "company name",
      "Business Address": "business address",
      "Business Telephone Number": "business phone",
      "Type of Business": "type of business",
      "License Number": "agency licence number",
      "License Expiration Date": "agency licence expiry",
      "Gun Custodian": "gun custodian name",
      "Pistol License No": "custodian licence number",
    }
    const companyMissing = filled.missingRequired.filter((r) => r in COMPANY_LABELS).map((r) => COMPANY_LABELS[r])
    if (companyMissing.length) return { error: `Complete your company profile first — still needed: ${companyMissing.join(", ")}.` }
  }

  const path = `clients/${kase.client_id}/sponsor-prefill/company-form-${Date.now()}.pdf`
  const { error: upErr } = await admin.storage
    .from("documents")
    .upload(path, Buffer.from(filled.bytes), { contentType: "application/pdf", upsert: true })
  if (upErr) return { error: "Couldn't prepare the form." }
  const { data: signed } = await admin.storage.from("documents").createSignedUrl(path, 300)
  await logSponsorCaseActivity({ action: "sponsor.company_form_prefilled", caseId, entity: "case", entityId: caseId })
  return { url: signed?.signedUrl }
}

/** SPN-05 — the gun custodian is structured company data, not a file. */
/**
 * The company profile — the rep enters the company ONCE (agency licence,
 * custodian, and the business address/phone/type the official form needs but the
 * applicant can't type for a sponsored guard). The company documents (SPN-01…) are
 * pre-filled from this, so it must be captured first. Required fields are named
 * back specifically on save.
 */
export async function saveCompanyProfile(formData: FormData): Promise<{ ok?: true; error?: string }> {
  await requireRole(["sponsor"])
  const caseId = String(formData.get("caseId") ?? "")
  const scope = await loadSponsorCase(caseId)
  if (!scope) return { error: "You don't have access to this case." }
  const g = (k: string) => String(formData.get(k) ?? "").trim()

  // The fields the company form can't be filled without.
  const required: Record<string, string> = {
    "Agency licence number": g("agency_license_number"),
    "Gun custodian name": g("custodian_name"),
    "Custodian NYPD licence number": g("custodian_license_number"),
    "Business street": g("business_street"),
    "Business city": g("business_city"),
    "Business state": g("business_state"),
    "Business ZIP": g("business_zip"),
    "Business phone": g("business_phone"),
    "Type of business": g("business_type"),
  }
  const missing = Object.entries(required)
    .filter(([, v]) => !v)
    .map(([label]) => label)
  if (missing.length) return { error: `Still needed: ${missing.join(", ")}.` }

  const admin = createAdminClient()
  const saved = await admin
    .from("sponsors")
    .update({
      agency_license_number: g("agency_license_number"),
      agency_license_expires: g("agency_license_expires") || null,
      custodian_name: g("custodian_name"),
      custodian_email: g("custodian_email") || null,
      custodian_phone: g("custodian_phone") || null,
      custodian_license_number: g("custodian_license_number"),
      business_street: g("business_street"),
      business_city: g("business_city"),
      business_state: g("business_state"),
      business_zip: g("business_zip"),
      business_phone: g("business_phone"),
      business_type: g("business_type"),
      dba_name: g("dba_name") || null,
      president_owner: g("president_owner") || null,
      qualifying_officer: g("qualifying_officer") || null,
      // H2 tri-state — whether the company holds an NYPD Carry Business licence.
      // "unsure"/"no" are valid answers (routed to staff); number/expiry only when yes.
      carry_business_status: g("carry_business_status") || null,
      carry_business_number: g("carry_business_status") === "yes" ? g("carry_business_number") || null : null,
      carry_business_expires: g("carry_business_status") === "yes" ? g("carry_business_expires") || null : null,
    })
    .eq("id", scope.sponsor_id).select("id").maybeSingle()
  if (saved.error || !saved.data) return { error: "Couldn't save the company profile. Please try again." }

  // SPN-05 (gun custodian) is satisfied by structured data, not a file — the one
  // place a sponsor packet row completes without an upload. SPN-04 (agency licence)
  // is still an uploaded document; recording the number here does not satisfy it.
  const custodian = await admin
    .from("case_requirements")
    .update({ status: "satisfied", notes: "Gun custodian recorded in the company profile." })
    .eq("case_id", caseId)
    .eq("req_code", "SPN-05")
  if (custodian.error) return { error: "Your company profile was saved, but the custodian item needs review. Please contact our team." }

  await logSponsorCaseActivity({ action: "sponsor.company_profile_saved", caseId, entity: "case", entityId: caseId })
  revalidatePath(`/sponsor/${caseId}`)
  return { ok: true }
}

/**
 * A rep REQUESTS a new worker (S1). The rep never self-provisions — this only records
 * a request; staff approve it and approval runs addSponsoredWorker with the admin
 * client. Written through the rep's OWN client, so RLS is the authority: the row is
 * accepted only for the rep's own sponsor_id, and the DB trigger raises the staff task
 * (a rep cannot write `tasks`). No case is created or looked up here — a later decline
 * can't reveal whether the applicant already had a file.
 */
export async function requestWorker(formData: FormData): Promise<{ ok?: true; error?: string }> {
  const { userId } = await requireRole(["sponsor"])
  const applicantName = String(formData.get("applicantName") ?? "").trim()
  const applicantEmail = String(formData.get("applicantEmail") ?? "").trim().toLowerCase()
  const assignmentRole = String(formData.get("assignmentRole") ?? "").trim()
  const requestedScope = String(formData.get("requestedScope") ?? "packet_only")
  if (!applicantName || !applicantEmail) return { error: "The worker's name and email are required." }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(applicantEmail)) return { error: "Enter a valid email for the worker." }
  const scope = (["packet_only", "assist", "full"] as const).includes(requestedScope as never)
    ? (requestedScope as "packet_only" | "assist" | "full")
    : "packet_only"

  const db = await createClient()
  const { data: prof } = await db.from("profiles").select("sponsor_id").eq("id", userId).maybeSingle()
  if (!prof?.sponsor_id) return { error: "Your account isn't linked to a company yet — contact your Gun License NYC team." }

  // RLS re-checks sponsor_id = our own and requested_by = us; the trigger raises the task.
  const { error } = await db.from("sponsor_worker_requests").insert({
    sponsor_id: prof.sponsor_id,
    requested_by: userId,
    applicant_name: applicantName,
    applicant_email: applicantEmail,
    assignment_role: assignmentRole || null,
    requested_scope: scope,
  })
  if (error) return { error: "Couldn't submit your request. Please try again." }

  revalidatePath("/sponsor/requests")
  return { ok: true }
}
