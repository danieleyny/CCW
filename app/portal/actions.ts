"use server"

import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requireRole } from "@/lib/auth"
import { logActivity } from "@/lib/activity"
import { inviteReference, inviteCohabitant } from "@/lib/outreach"
import type { DocumentType } from "@/lib/doc-types"
import { enforceUploadedFile, UploadRejected } from "@/lib/files/enforce"
import { satisfySystemRequirement } from "@/lib/requirements/system-checks"
import { convertApplicantPhotoSafely } from "@/lib/files/photo-convert-safe"
import { closePhotoConversionTask, raisePhotoConversionTask } from "@/lib/requirements/photo-conversion"
import { maybeAdvanceStage } from "@/lib/cases/advance"
import { smartDocument } from "@/lib/requirements/smart-documents"
import { requiredReferences } from "@/lib/intake/schema"
import { referenceComposition, familyCapMessage } from "@/lib/references/composition"
import type { WizardAnswers } from "@/lib/intake/answers"
import { notifyTeamOfPortalMessage } from "@/lib/messages/team-notification"
import { synchronizeHouseholdCaseState } from "@/lib/cohabitants/synchronize"
import { guardCaseAccess } from "@/lib/armed-guard/access"

/** Verify the signed-in client owns this case and return its client_id. */
async function ownedCase(caseId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("cases")
    .select("id, client_id")
    .eq("id", caseId)
    .maybeSingle() // RLS → null if not theirs
  return data
}

// ── Document recording (file already uploaded to Storage by the browser) ──────
export async function recordDocument(input: {
  documentId: string
  caseId: string
  type: DocumentType
  /** The requirement this upload answers, when the UI knows it. */
  reqCode?: string
  /**
   * Smart documents: what the applicant tagged this file as (e.g. "us_passport").
   * When set, the SAME uploaded file binds to every outstanding requirement that
   * kind legitimately covers — a passport answers photo ID, date of birth, and
   * citizenship at once, so they never upload it three times.
   */
  documentKind?: string
  path: string
  fileName: string
}) {
  await requireRole(["client"])
  const supabase = await createClient()

  const kase = await ownedCase(input.caseId)
  if (!kase) throw new Error("Case not found")
  if (!(await guardCaseAccess(input.caseId)).allowed) throw new Error("Case unavailable")

  // The storage path must live under this client's own folder.
  if (!input.path.startsWith(`clients/${kase.client_id}/`)) {
    throw new Error("Invalid upload path")
  }

  // Employer attestations belong to the sponsor, even when an applicant has a
  // copy of the paperwork. Never let a client label an upload as a sponsor's
  // completed requirement or expose it through the sponsor workflow.
  if (input.reqCode) {
    const admin = createAdminClient() // Check ownership of the registry rule on this owned case.
    const { data: sponsorRequirement, error: lookupError } = await admin
      .from("case_requirements")
      .select("id, requirements!inner(party)")
      .eq("case_id", input.caseId)
      .eq("req_code", input.reqCode)
      .eq("requirements.party", "sponsor")
      .limit(1)
    if (lookupError || input.reqCode.startsWith("SPN-") || (sponsorRequirement?.length ?? 0) > 0) {
      await admin.storage.from("documents").remove([input.path])
      return { error: "Please upload employer paperwork as a supporting document in your armed guard workspace." }
    }
  }

  // FMT-01, server side — the client check is bypassable (see lib/files/enforce).
  // Service role: reading storage metadata and removing a rejected object, both
  // before we've decided this upload is legitimate enough to record. A rejection
  // carries a SAFE, specific reason (wrong type, too large) — return it so the
  // uploader can show it instead of a generic "try again" (P2.2). Any other failure
  // still throws and stays generic on the client.
  let fileName: string
  try {
    fileName = await enforceUploadedFile(createAdminClient(), { path: input.path, fileName: input.fileName })
  } catch (e) {
    if (e instanceof UploadRejected) return { error: e.message }
    throw e
  }

  const { count } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("case_id", input.caseId)
    .eq("type", input.type)
  const version = (count ?? 0) + 1

  // Applicant PHOTO: convert toward the portal's format/dimensions for a concierge client
  // (finding 8). The converted JPEG becomes the filed file; the ORIGINAL is kept, and a
  // note records what changed. A PDF/unsupported file is kept as-is and flagged for a
  // person to convert — never silently accepted as compliant.
  let filePath = input.path
  let originalPath: string | null = null
  let conversionNote: string | null = null
  let conversionPending = false
  if (input.type === "applicant_photo") {
    // Fail open to a staff task after the original is safely stored. Native image
    // conversion is a convenience, never a reason to lose or reject an upload.
    conversionPending = true
    conversionNote = "Received safely, but automatic formatting could not be completed. Staff must prepare and verify this photo before filing."
    const admin = createAdminClient()
    const { data: blob } = await admin.storage.from("documents").download(input.path)
    if (blob) {
      const contentType = blob.type || `image/${(fileName.split(".").pop() ?? "").toLowerCase()}`
      const buf = Buffer.from(await blob.arrayBuffer())
      const converted = await convertApplicantPhotoSafely(buf, contentType)
      if (converted) {
        const dir = input.path.replace(/\/[^/]+$/, "")
        const convPath = `${dir}/converted-photo.jpg`
        const up = await admin.storage.from("documents").upload(convPath, converted.buffer, { contentType: "image/jpeg", upsert: true })
        if (!up.error) {
          filePath = convPath
          originalPath = input.path
          conversionNote = `Auto-converted: ${converted.note}. This fixes format and size only — a person must still confirm the photo itself (no hat/glasses, facing forward, recent).`
          fileName = "converted-photo.jpg"
          conversionPending = false
        }
      }
    }
  }

  const { error } = await supabase.from("documents").insert({
    id: input.documentId,
    case_id: input.caseId,
    client_id: kase.client_id,
    type: input.type,
    status: "pending",
    file_path: filePath,
    file_name: fileName,
    original_file_path: originalPath,
    conversion_note: conversionNote,
    conversion_pending: conversionPending,
    req_code: input.reqCode ?? null,
    version,
  })
  if (error) {
    // The browser has already written the object, but the database row is what makes
    // it visible in the portal/admin. Never strand an unlinked sensitive file when
    // that second step fails. Service role is required because client Storage DELETE
    // is intentionally disabled by the retention/privacy policy.
    await createAdminClient().storage.from("documents").remove([input.path])
    console.error("Document upload reached storage but could not be recorded.", {
      code: error.code,
      caseId: input.caseId,
      type: input.type,
    })
    return {
      error: "The file reached secure storage, but we couldn't finish adding it to your checklist. Please try once more.",
    }
  }

  // A file that still needs a human to convert it is OUR work — raise a staff task so it
  // never sits behind a footnote. Idempotent per case (one open photo-conversion task).
  if (conversionPending) {
    await raisePhotoConversionTask(createAdminClient(), input.caseId)
  }

  // Bind the upload to its matching requirement(s) so the consultant sees the
  // evidence attached. Status stays pending until staff review approves it —
  // satisfaction is a review decision, not an upload event. Nothing here
  // auto-satisfies or bypasses the CP-5 QA gate; it only sets document_id.
  //
  // Three ways to resolve which requirement(s) this file answers:
  //  1. SMART DOCUMENT — the applicant tagged a kind (e.g. passport). Fan the
  //     same file across every OUTSTANDING requirement that kind covers on this
  //     case (a passport → IDN-01/02/03). Upload once, all attached.
  //  2. A specific req_code from the UI — bind that single requirement.
  //  3. Neither — fall back to matching the registry document_type. (IDN-01/02/03
  //     all declare type "id", so this is the coarse path used only when the UI
  //     couldn't name the requirement.)
  // Bind via the SERVICE ROLE: case_requirements is staff-writable only
  // (case_requirements_write = is_staff_or_admin()), so the applicant's own RLS
  // client CANNOT set document_id — the update silently no-ops and the evidence
  // never binds (staff can't see it, and smart-cover siblings never light up).
  // This is the documented service-role pattern: a client-initiated write to a
  // staff-only table with server-derived values, scoped to this owned case.
  const bindDb = createAdminClient()
  const smart = input.documentKind ? smartDocument(input.documentKind) : undefined
  const boundReqCodes: string[] = []
  if (smart) {
    const { data: rows } = await bindDb
      .from("case_requirements")
      .select("id, req_code, requirements!inner(party)")
      .eq("case_id", input.caseId)
      .eq("requirements.party", "applicant")
      .in("req_code", smart.reqCodes)
      .neq("status", "satisfied")
    for (const r of rows ?? []) {
      await bindDb.from("case_requirements").update({ document_id: input.documentId }).eq("id", r.id)
      boundReqCodes.push(r.req_code)
    }
  } else {
    const { data: matchingReqs } = input.reqCode
      ? await bindDb
          .from("case_requirements")
          .select("id, req_code, requirements!inner(party)")
          .eq("case_id", input.caseId)
          .eq("requirements.party", "applicant")
          .eq("req_code", input.reqCode)
          .neq("status", "satisfied")
      : await bindDb
          .from("case_requirements")
          .select("id, req_code, requirements!inner(document_type, party)")
          .eq("case_id", input.caseId)
          .eq("requirements.party", "applicant")
          .eq("requirements.document_type", input.type)
          .neq("status", "satisfied")
    for (const r of matchingReqs ?? []) {
      await bindDb.from("case_requirements").update({ document_id: input.documentId }).eq("id", r.id)
      boundReqCodes.push(r.req_code)
    }
  }

  // Replacing a PDF photo with a usable image resolves OUR conversion work. The
  // bound document already controls readiness; close the matching staff task too
  // so the admin queue cannot keep showing work that no longer exists.
  if (input.type === "applicant_photo" && !conversionPending) {
    await closePhotoConversionTask(bindDb, input.caseId)
  }

  // FMT-01 is a control we run, not a box the customer ticks: the upload just
  // passed the size/type/filename check, so the control is satisfied by evidence.
  await satisfySystemRequirement(createAdminClient(), input.caseId, "FMT-01")

  // Documents are coming in — say so on the case instead of leaving the customer
  // staring at a stage that predates everything they've done.
  await maybeAdvanceStage(createAdminClient(), input.caseId, "document_collection", "document.uploaded")

  await logActivity({
    action: "document.uploaded",
    caseId: input.caseId,
    clientId: kase.client_id,
    entity: "document",
    entityId: input.documentId,
    // Record the multi-attach so the audit trail shows one file answered several
    // requirements (e.g. a passport → IDN-01, IDN-02, IDN-03).
    detail: {
      type: input.type,
      version,
      ...(input.documentKind ? { documentKind: input.documentKind } : {}),
      ...(boundReqCodes.length ? { boundReqCodes } : {}),
    },
  })

  revalidatePath("/portal/documents")
  revalidatePath("/portal/checklist")
  revalidatePath("/portal")
  // The concierge applicant's vault lives on /portal/concierge — without this, a
  // concierge upload's router.refresh() served the stale (pre-upload) route and
  // the card never flipped to "Received".
  revalidatePath("/portal/concierge")
  revalidatePath("/portal/armed-guard")
}

// ── References collector ──────────────────────────────────────────────────────
const referenceSchema = z.object({
  caseId: z.string().uuid(),
  name: z.string().min(2, "Enter a name"),
  relationship: z.string().optional(),
  isFamily: z.string().optional(),
  contactEmail: z.string().email().or(z.literal("")).optional(),
  contactPhone: z.string().optional(),
  knownDuration: z.string().max(120).optional(),
})

export type CollectorState = { error?: string; ok?: boolean; warning?: string; invited?: boolean }

export async function addReference(_prev: CollectorState, formData: FormData): Promise<CollectorState> {
  await requireRole(["client"])
  const parsed = referenceSchema.safeParse({
    caseId: formData.get("caseId"),
    name: formData.get("name"),
    relationship: formData.get("relationship") ?? "",
    isFamily: formData.get("isFamily") ?? undefined,
    contactEmail: formData.get("contactEmail") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    knownDuration: formData.get("knownDuration") ?? "",
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  const v = parsed.data
  const supabase = await createClient()

  // Enforce BOTH the count and the composition (38 RCNY §5-05(b)(8)) server-side —
  // the UI blocks it too, but the rule can't live only in the client. How many this
  // track needs, and the family cap, come from the ONE composition rule.
  const [{ data: kase }, { data: intakeRow }, { data: existing }] = await Promise.all([
    supabase.from("cases").select("is_renewal, license_track").eq("id", v.caseId).maybeSingle(),
    supabase.from("intake_sessions").select("answers").eq("case_id", v.caseId).maybeSingle(),
    supabase.from("character_references").select("is_family").eq("case_id", v.caseId),
  ])
  const answers = (intakeRow?.answers ?? {}) as WizardAnswers
  const required = requiredReferences(answers, {
    isRenewal: !!kase?.is_renewal,
    licenseTrack: (kase?.license_track ?? undefined) as
      | "concealed_carry"
      | "carry_guard"
      | "special_carry_guard"
      | "sponsored_unresolved"
      | undefined,
  })
  const refs = existing ?? []
  if (refs.length >= required) {
    return { error: `You already have ${required} reference${required === 1 ? "" : "s"}.` }
  }
  const comp = referenceComposition(refs, required)
  if (v.isFamily === "on" && comp.familyCapReached) {
    return { error: familyCapMessage(comp.maxFamily, required) }
  }

  const { data: created, error } = await supabase
    .from("character_references")
    .insert({
      case_id: v.caseId,
      name: v.name,
      relationship: v.relationship || null,
      is_family: v.isFamily === "on",
      contact_email: v.contactEmail || null,
      contact_phone: v.contactPhone || null,
      known_duration: v.knownDuration?.trim() || null,
      received: false,
    })
    .select("id")
    .single()
  if (error) return { error: error.message }
  await logActivity({ action: "reference.added", caseId: v.caseId, entity: "character_reference", entityId: created.id })

  // Auto-invite: if we have an email, mint the tokenized request and send it
  // immediately so the reference can self-serve without the applicant chasing
  // them. Through the ONE outreach helper — lib/outreach owns token minting,
  // sent_at stamping and the email copy for every invite path. (Service role:
  // client-initiated write of a token the client must never read back.)
  if (v.contactEmail) {
    await inviteReference(createAdminClient(), created.id)
  }

  revalidatePath("/portal/people")
  return { ok: true }
}

export async function deleteReference(id: string, caseId: string) {
  await requireRole(["client"])
  const supabase = await createClient()
  await supabase.from("character_references").delete().eq("id", id)
  revalidatePath("/portal/people")
  void caseId
}

// ── Cohabitant collector ──────────────────────────────────────────────────────
const cohabitantSchema = z.object({
  caseId: z.string().uuid(),
  name: z.string().min(2, "Enter a name"),
  relationship: z.string().trim().min(2, "Enter their relationship to you").max(100),
  contactEmail: z.string().trim().email("Enter a valid email so we can send their affidavit"),
})

export async function addCohabitant(_prev: CollectorState, formData: FormData): Promise<CollectorState> {
  await requireRole(["client"])
  const parsed = cohabitantSchema.safeParse({
    caseId: formData.get("caseId"),
    name: formData.get("name"),
    relationship: formData.get("relationship") ?? "",
    contactEmail: formData.get("contactEmail") ?? "",
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  const v = parsed.data
  const supabase = await createClient()
  const kase = await ownedCase(v.caseId)
  if (!kase) return { error: "Case not found." }

  const { data: created, error } = await supabase
    .from("cohabitants")
    .insert({
      case_id: v.caseId,
      name: v.name,
      relationship: v.relationship,
      contact_email: v.contactEmail,
      affidavit_status: "not_started",
    })
    .select("id")
    .single()
  if (error) return { error: "We couldn't add that household member. Please check the details and try again." }

  const admin = createAdminClient()
  try {
    await synchronizeHouseholdCaseState(admin, v.caseId)
  } catch (syncError) {
    // Compensate before outreach: if the mutually-exclusive requirement switch
    // did not complete, do not leave a half-added person or send a confusing link.
    await admin.from("cohabitants").delete().eq("id", created.id)
    try {
      await synchronizeHouseholdCaseState(admin, v.caseId)
    } catch (recoveryError) {
      console.error("[cohabitant.add] compensation synchronization failed", recoveryError)
    }
    console.error("[cohabitant.add] household synchronization failed", syncError)
    return { error: "We couldn't update your household requirements. Nothing was sent; please try again." }
  }

  // Auto-invite the cohabitant to complete + notarize their affidavit in-system.
  // Through the ONE outreach helper — an inline copy of it here minted the token
  // without stamping sent_at, so the link-journey tracker and the 3/7-day
  // reminder rule never saw this invite. (Service role: client-initiated write
  // of a token the client must never read back.)
  let invited = false
  let warning: string | undefined
  try {
    const invite = await inviteCohabitant(admin, created.id)
    invited = invite?.emailed === true
    if (!invited) {
      warning = invite?.reason === "rejected"
        ? "Household updated, but that email address rejected the invitation. Check it or copy the secure link below."
        : "Household updated and the secure link is ready, but we couldn't email it just now. Copy the link below to send it yourself."
    }
  } catch (inviteError) {
    console.error("[cohabitant.add] invitation failed after household synchronization", inviteError)
    warning = "Household updated, but we couldn't email the affidavit link just now. Copy the secure link below to send it yourself."
  }

  await logActivity({
    action: "cohabitant.added",
    caseId: v.caseId,
    entity: "cohabitant",
    entityId: created.id,
    detail: { relationship: v.relationship, invitation_emailed: invited },
  })

  revalidatePath("/portal/people")
  revalidatePath("/portal/checklist")
  revalidatePath("/portal/forms")
  revalidatePath("/portal/documents")
  revalidatePath("/portal/intake")
  revalidatePath("/portal")
  revalidatePath("/admin/cases", "layout")
  return { ok: true, invited, warning }
}

const deleteCohabitantSchema = z.object({ id: z.string().uuid(), caseId: z.string().uuid() })

export async function deleteCohabitant(id: string, caseId: string): Promise<CollectorState> {
  await requireRole(["client"])
  const parsed = deleteCohabitantSchema.safeParse({ id, caseId })
  if (!parsed.success) return { error: "That household member could not be found." }

  const supabase = await createClient()
  const { data: cohabitant, error: findError } = await supabase
    .from("cohabitants")
    .select("id, case_id, name, affidavit_status")
    .eq("id", parsed.data.id)
    .eq("case_id", parsed.data.caseId)
    .maybeSingle()
  if (findError || !cohabitant) return { error: "That household member could not be found. Refresh and try again." }
  if (cohabitant.affidavit_status !== "not_started") {
    return { error: "This affidavit already contains a response. Contact your case team if the household member must be corrected." }
  }

  const admin = createAdminClient()
  // Revoke the public capability before deletion. The caller's RLS-scoped read
  // above proved ownership; service role is limited to the system token field.
  const { error: revokeError } = await admin
    .from("cohabitants")
    .update({ token_revoked_at: new Date().toISOString() })
    .eq("id", cohabitant.id)
  if (revokeError) return { error: "We couldn't revoke that affidavit link. Please try again." }

  const { data: removed, error: deleteError } = await supabase
    .from("cohabitants")
    .delete()
    .eq("id", cohabitant.id)
    .eq("case_id", cohabitant.case_id)
    .eq("affidavit_status", "not_started")
    .select("id")
    .maybeSingle()
  if (deleteError || !removed) return { error: "We couldn't remove that household member. Refresh and try again." }

  let warning: string | undefined
  try {
    await synchronizeHouseholdCaseState(admin, cohabitant.case_id)
  } catch (syncError) {
    console.error("[cohabitant.remove] household synchronization failed after removal", syncError)
    warning = "The household member was removed, but the checklist may take a moment to refresh. Your case team has been notified."
  }

  await logActivity({
    action: "cohabitant.removed",
    caseId: cohabitant.case_id,
    entity: "cohabitant",
    entityId: cohabitant.id,
    detail: { invitation_revoked: true },
  })

  revalidatePath("/portal/people")
  revalidatePath("/portal/checklist")
  revalidatePath("/portal/forms")
  revalidatePath("/portal/documents")
  revalidatePath("/portal/intake")
  revalidatePath("/portal")
  revalidatePath("/admin/cases", "layout")
  return { ok: true, warning }
}

// ── Messaging ─────────────────────────────────────────────────────────────────
export async function sendMessage(caseId: string, body: string) {
  const { userId, email, profile } = await requireRole(["client"])
  const trimmed = body.trim()
  if (!trimmed) return
  const supabase = await createClient()
  // Staff thread only (engagement_id stays null); the instructor never sees it.
  const { error } = await supabase
    .from("messages")
    .insert({ case_id: caseId, sender_id: userId, body: trimmed })
  if (error) throw error
  await logActivity({ action: "message.sent", caseId, entity: "message", detail: { from: "client" } })
  after(() =>
    notifyTeamOfPortalMessage({
      caseId,
      senderName: profile.full_name,
      senderEmail: email,
      thread: "concierge",
    })
  )
  revalidatePath("/portal/messages")
}

/**
 * Send a message on the applicant↔instructor thread for an engagement. Used by
 * BOTH surfaces (the applicant's marketplace panel and the instructor's case
 * view); RLS enforces that each party may only touch their own engagement's
 * thread. `threadKey` is the engagement id (MessageThread passes it opaquely).
 */
export async function sendEngagementMessage(engagementId: string, body: string) {
  const { userId, email, profile } = await requireRole(["client", "instructor"])
  const role = profile.role
  const trimmed = body.trim()
  if (!trimmed || !engagementId) return
  const supabase = await createClient()

  // Both parties can read their own engagement (RLS) → derive the case id.
  const { data: eng } = await supabase
    .from("engagements")
    .select("id, case_id, instructor_id")
    .eq("id", engagementId)
    .maybeSingle()
  if (!eng) throw new Error("Engagement not found")

  const { error } = await supabase.from("messages").insert({
    case_id: eng.case_id,
    engagement_id: engagementId,
    sender_id: userId,
    body: trimmed,
  })
  if (error) throw error

  // Notify the other party in-app (service role — no PII crosses the wall).
  const admin = createAdminClient()
  if (role === "instructor") {
    const { data: kase } = await admin
      .from("cases")
      .select("clients(profile_id)")
      .eq("id", eng.case_id)
      .single()
    const client = kase?.clients as unknown as { profile_id: string | null } | null
    if (client?.profile_id) {
      await admin.from("notifications").insert({
        recipient: client.profile_id, case_id: eng.case_id, kind: "info",
        title: "New message from your instructor", body: trimmed.slice(0, 140),
        link: "/portal/marketplace",
      })
    }
  } else {
    const { data: instr } = await admin
      .from("instructors").select("profile_id").eq("id", eng.instructor_id).single()
    if (instr?.profile_id) {
      await admin.from("notifications").insert({
        recipient: instr.profile_id, case_id: eng.case_id, kind: "info",
        title: "New message from your applicant", body: trimmed.slice(0, 140),
        link: "/instructor/cases",
      })
    }
  }

  await logActivity({ action: "message.sent", caseId: eng.case_id, entity: "message", detail: { from: role, engagement: engagementId } })
  if (role === "client") {
    after(() =>
      notifyTeamOfPortalMessage({
        caseId: eng.case_id,
        senderName: profile.full_name,
        senderEmail: email,
        thread: "instructor",
      })
    )
  }
  revalidatePath("/portal/marketplace")
  revalidatePath(`/instructor/cases/${eng.case_id}`)
}

/**
 * Mark the OTHER party's messages in this engagement's applicant↔instructor
 * lane as read — called when a party opens the thread (both the applicant
 * marketplace and the instructor case view). Powers the "unopened for an hour
 * → email" nudge: a read message never nudges.
 */
export async function markEngagementMessagesRead(engagementId: string) {
  const { userId } = await requireRole(["client", "instructor"])
  if (!engagementId) return
  const supabase = await createClient()
  // RLS confirms the caller may see this engagement (both parties can).
  const { data: eng } = await supabase.from("engagements").select("id").eq("id", engagementId).maybeSingle()
  if (!eng) return
  // Service role to flip `read` across the lane (instructors have no messages
  // UPDATE grant); scoped to THIS engagement's non-staff lane and to messages
  // the caller did NOT send.
  const admin = createAdminClient()
  await admin
    .from("messages")
    .update({ read: true })
    .eq("engagement_id", engagementId)
    .eq("staff_only", false)
    .eq("read", false)
    .neq("sender_id", userId)
}

// ── Referral channel consent ──────────────────────────────────────────────────
/**
 * The applicant chooses whether the company that introduced them may see their
 * PROGRESS STAGE (never their file). Default is no sharing; this is explicit and
 * revocable. The RPCs are SECURITY DEFINER + owner-guarded — the referrer can never
 * call them.
 */
const REFERRAL_CONSENT_VERSION = "v1"

export async function setReferralConsent(caseId: string, share: boolean) {
  await requireRole(["client"])
  const owned = await ownedCase(caseId)
  if (!owned) return { error: "Case not found." }
  const supabase = await createClient()
  const { error } = share
    ? await supabase.rpc("referral_record_consent", { p_case_id: caseId, p_version: REFERRAL_CONSENT_VERSION })
    : await supabase.rpc("referral_revoke", { p_case_id: caseId })
  if (error) return { error: "Couldn't update your sharing choice." }
  await logActivity({ action: share ? "referral.consent_granted" : "referral.consent_revoked", caseId })
  revalidatePath("/portal")
  return { ok: true }
}
