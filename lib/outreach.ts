/**
 * Tokenized outreach: the one place a reference or household member gets their
 * private link minted and mailed.
 *
 * This logic lived only inside the /portal/people form actions, so the checklist
 * had no way to invite anybody — which is half of why COH-01 and REF-01 were
 * dead ends there. Both surfaces now call these.
 *
 * A resend rotates a revoked token and always resets the 30-day window, so a
 * link someone lost can be killed and reissued without touching anything else.
 *
 * NOTE ON DELIVERY: with no Resend key configured, sendEmail logs instead of
 * sending. The link is still minted and shown in the portal for the applicant to
 * copy — the invitation is never silently lost.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"
import { newReferenceToken, tokenExpiry } from "@/lib/references/process"
import { BRANDS } from "@/config/brands"
import { brandUrl } from "@/lib/brand/origin"
import { caseBrandFor } from "@/lib/brand/case"
import { recordReferenceDelivery } from "@/lib/references/delivery"

type DB = SupabaseClient<Database>

/**
 * The applicant's name, for the invite email — a recipient who instantly sees
 * WHO added them is far more likely to act than one greeted by "an applicant".
 * Same join the token pages (/r, /c) already use. Null when unresolvable, so
 * callers fall back to the impersonal wording rather than sending "undefined".
 */
async function applicantNameFor(admin: DB, caseId: string): Promise<string | null> {
  const { data: kase } = await admin.from("cases").select("clients(full_name)").eq("id", caseId).maybeSingle()
  const name = (kase?.clients as unknown as { full_name: string } | null)?.full_name?.trim()
  return name || null
}

export interface InviteResult {
  /** The private link, whether or not email delivery was possible. */
  link: string
  /** True when the provider accepted the message. Delivery is tracked separately. */
  emailed: boolean
  /**
   * True when there was an address on file to send to — even if delivery then
   * failed. Lets callers tell "no email on file" (applicant must copy the link)
   * apart from "we tried to email but it didn't go" (a delivery/config problem).
   */
  hadEmail: boolean
  /** When `hadEmail` but not `emailed`: WHY. "not_configured" = delivery isn't set up (we
   *  couldn't send); "rejected" = the provider tried and refused the address. */
  reason?: "not_configured" | "rejected"
}

/** Mint (or rotate) a reference's link and email it if we have an address. */
export async function inviteReference(admin: DB, referenceId: string): Promise<InviteResult | null> {
  const { data: ref } = await admin
    .from("character_references")
    .select("id, case_id, name, contact_email")
    .eq("id", referenceId)
    .maybeSingle()
  if (!ref) return null

  const { data: existing } = await admin
    .from("reference_requests")
    .select("id, token, nudge_token, revoked_at")
    .eq("reference_id", referenceId)
    .maybeSingle()

  let token: string
  let requestId: string
  if (existing) {
    requestId = existing.id
    token = existing.revoked_at ? newReferenceToken() : existing.token
    await admin
      .from("reference_requests")
      .update({
        token,
        // The nudge capability is STABLE across resends — the applicant may hold
        // it in an old reminder email. Mint only if this row never had one.
        nudge_token: existing.nudge_token ?? newReferenceToken(),
        status: "sent",
        sent_at: new Date().toISOString(),
        expires_at: tokenExpiry(),
        revoked_at: null,
      })
      .eq("id", existing.id)
  } else {
    token = newReferenceToken()
    const { data: created, error } = await admin
      .from("reference_requests")
      .insert({
        reference_id: referenceId,
        case_id: ref.case_id,
        token,
        nudge_token: newReferenceToken(),
        status: "sent",
        sent_at: new Date().toISOString(),
        expires_at: tokenExpiry(),
      })
      .select("id")
      .single()
    if (error || !created) throw new Error(error?.message ?? "Could not create the reference invitation")
    requestId = created.id
  }

  const brandKey = await caseBrandFor(admin, ref.case_id)
  const link = brandUrl(brandKey, `/r/${token}`)
  if (!ref.contact_email) return { link, emailed: false, hadEmail: false }

  const applicant = await applicantNameFor(admin, ref.case_id)
  const { html, text } = renderEmail({
    brand: brandKey,
    // Lead with WHO asked — that's the line the inbox preview shows.
    preheader: applicant
      ? `${applicant} asked you to be a character reference — confirm in about a minute.`
      : "Confirm your character reference for a NYC carry-license application — takes a minute.",
    eyebrow: "Action needed",
    heading: applicant ? `${applicant} listed you as a character reference` : "Confirm your character reference",
    paragraphs: [
      `Hi ${ref.name},`,
      `${applicant ?? "An applicant"} listed you as a character reference for their NYC concealed-carry license. Please confirm and attest — it takes a minute, and no account is needed. We'll build the letter from your answers and show you how to get it notarized — you'll sign it in front of the notary, not before.`,
    ],
    cta: { label: "Confirm your reference →", url: link },
    footnote: "This secure link expires in 30 days. If you weren't expecting this, you can ignore this email.",
    recipientReason: "You received this because an applicant listed you as a character reference.",
  })
  const res = await sendEmail({
    brand: brandKey,
    to: ref.contact_email,
    subject: `Character reference request — ${BRANDS[brandKey].name}`,
    html,
    text,
  })
  // The send API accepting a message is only the first delivery state. Persist
  // its provider id so signed webhooks can later prove delivered/delayed/bounced.
  const providerId = res.skipped === false && !("error" in res) ? res.id ?? null : null
  const emailed = !!providerId
  const deliveryStatus = emailed ? "accepted" : res.skipped ? "skipped" : "failed"
  const detail = res.skipped
    ? "Email delivery is not configured."
    : "error" in res
      ? String(res.error?.message ?? "The email provider rejected the send request.")
      : providerId
        ? null
        : "The email provider did not return a message id."
  const attemptedAt = new Date().toISOString()
  await admin
    .from("reference_requests")
    .update({
      emailed,
      resend_email_id: providerId,
      email_delivery_status: deliveryStatus,
      email_delivery_updated_at: attemptedAt,
      email_delivery_detail: detail,
      email_last_attempt_at: attemptedAt,
    })
    .eq("id", requestId)
  if (!emailed) {
    await recordReferenceDelivery(admin, requestId, deliveryStatus, {
      providerEmailId: providerId,
      occurredAt: attemptedAt,
      detail,
      // A manual resend is a new attempt and should be able to raise a fresh
      // alert even when the previous attempt failed in the same way.
      alertKey: `${requestId}:${deliveryStatus}:${attemptedAt}`,
    })
  }
  // reason distinguishes "we couldn't send" (delivery not configured) from "that address
  // was rejected" (the provider tried and refused) — different messages to the applicant.
  const reason = emailed ? undefined : res.skipped ? ("not_configured" as const) : ("rejected" as const)
  return { link, emailed, hadEmail: true, reason }
}

/** Mint (or rotate) a household member's link and email it if we have an address. */
export async function inviteCohabitant(admin: DB, cohabitantId: string): Promise<InviteResult | null> {
  const { data: cohab } = await admin
    .from("cohabitants")
    .select("id, case_id, name, contact_email, token, token_revoked_at")
    .eq("id", cohabitantId)
    .maybeSingle()
  if (!cohab) return null

  const token = !cohab.token || cohab.token_revoked_at ? newReferenceToken() : cohab.token
  await admin
    .from("cohabitants")
    // sent_at mirrors reference_requests: it stamps every (re)send, so the
    // 3/7-day reminder clock and the "invited" state track the LAST invite.
    .update({ token, token_expires_at: tokenExpiry(), token_revoked_at: null, sent_at: new Date().toISOString() })
    .eq("id", cohab.id)

  const brandKey = await caseBrandFor(admin, cohab.case_id)
  const link = brandUrl(brandKey, `/c/${token}`)
  if (!cohab.contact_email) return { link, emailed: false, hadEmail: false }

  const applicant = await applicantNameFor(admin, cohab.case_id)
  const { html, text } = renderEmail({
    brand: brandKey,
    // Lead with WHO listed them — that's the line the inbox preview shows.
    preheader: applicant
      ? `${applicant} listed you as a household member — complete a short affidavit.`
      : "Confirm and complete your cohabitant affidavit — no account needed.",
    eyebrow: "Action needed",
    heading: applicant ? `${applicant} listed you as a household member` : "Complete your cohabitant affidavit",
    paragraphs: [
      `Hi ${cohab.name},`,
      applicant
        ? `${applicant} listed you as a household member on their NYC concealed-carry license application. Please confirm and complete a short affidavit — no account needed. We'll build the document for you and show you how to get it notarized — you'll sign it in front of the notary, not before.`
        : "You were listed as a household member on a NYC concealed-carry license application. Please confirm and complete a short affidavit — no account needed. We'll build the document for you and show you how to get it notarized — you'll sign it in front of the notary, not before.",
    ],
    cta: { label: "Complete your affidavit →", url: link },
    footnote: "This secure link expires in 30 days. If you weren't expecting this, you can ignore this email.",
    recipientReason: "You received this because an applicant listed you as a member of their household.",
  })
  const res = await sendEmail({
    brand: brandKey,
    to: cohab.contact_email,
    subject: `Please complete a cohabitant affidavit — ${BRANDS[brandKey].name}`,
    html,
    text,
  })
  // emailed reflects ACTUAL delivery (see inviteReference).
  const emailed = res.skipped === false && !("error" in res)
  const reason = emailed ? undefined : res.skipped ? ("not_configured" as const) : ("rejected" as const)
  return { link, emailed, hadEmail: true, reason }
}
