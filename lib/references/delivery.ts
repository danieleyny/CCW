import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { BRANDS } from "@/config/brands"
import { brandUrl } from "@/lib/brand/origin"
import { caseBrandFor } from "@/lib/brand/case"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"

type DB = SupabaseClient<Database>

export type ReferenceDeliveryStatus =
  | "not_sent"
  | "skipped"
  | "accepted"
  | "scheduled"
  | "sent"
  | "delivered"
  | "delayed"
  | "opened"
  | "clicked"
  | "bounced"
  | "complained"
  | "failed"
  | "suppressed"

export const REFERENCE_DELIVERY_PROBLEMS = [
  "skipped",
  "delayed",
  "bounced",
  "complained",
  "failed",
  "suppressed",
] as const satisfies readonly ReferenceDeliveryStatus[]

const hardFailures = new Set<ReferenceDeliveryStatus>([
  "skipped",
  "bounced",
  "complained",
  "failed",
  "suppressed",
])

const statusRank: Record<ReferenceDeliveryStatus, number> = {
  not_sent: 0,
  skipped: 0,
  accepted: 1,
  scheduled: 1,
  sent: 2,
  delayed: 3,
  delivered: 4,
  opened: 5,
  clicked: 5,
  bounced: 6,
  complained: 6,
  failed: 6,
  suppressed: 6,
}

const cleanDetail = (value: string | null | undefined) => value?.trim().slice(0, 500) || null

interface AlertContext {
  requestId: string
  caseId: string
  referenceName: string
  referenceEmail: string | null
  applicantName: string
  applicantProfileId: string | null
}

async function contextForRequest(admin: DB, requestId: string): Promise<AlertContext | null> {
  const { data: request } = await admin
    .from("reference_requests")
    .select("id, case_id, reference_id")
    .eq("id", requestId)
    .maybeSingle()
  if (!request) return null

  const [{ data: reference }, { data: kase }] = await Promise.all([
    admin
      .from("character_references")
      .select("name, contact_email")
      .eq("id", request.reference_id)
      .maybeSingle(),
    admin
      .from("cases")
      .select("clients(full_name, profile_id)")
      .eq("id", request.case_id)
      .maybeSingle(),
  ])
  const client = kase?.clients as unknown as { full_name: string; profile_id: string | null } | null
  if (!reference || !client) return null

  return {
    requestId: request.id,
    caseId: request.case_id,
    referenceName: reference.name,
    referenceEmail: reference.contact_email,
    applicantName: client.full_name,
    applicantProfileId: client.profile_id,
  }
}

async function alertOnce(
  admin: DB,
  context: AlertContext,
  alertKey: string,
  opts: { delayed?: boolean; detail?: string | null }
): Promise<boolean> {
  const { data: inserted } = await admin
    .from("reminder_log")
    .upsert(
      {
        rule_key: "reference_email_delivery",
        target: context.requestId,
        window_key: alertKey,
        case_id: context.caseId,
      },
      { onConflict: "rule_key,target,window_key", ignoreDuplicates: true }
    )
    .select("id")
  if (!inserted?.length) return false

  const delayed = !!opts.delayed
  const title = delayed ? "A reference email is delayed" : "A reference email was not delivered"
  const body = delayed
    ? `Delivery to ${context.referenceName} is taking longer than expected. We are monitoring it; you can also copy their private link from References & household.`
    : `We could not deliver the invitation to ${context.referenceName}. Check the email address, resend it, or copy their private link from References & household.`

  if (context.applicantProfileId) {
    await admin.from("notifications").insert({
      recipient: context.applicantProfileId,
      case_id: context.caseId,
      kind: delayed ? "info" : "action_required",
      title,
      body,
      link: "/portal/people",
    })
  }

  const caseBrand = await caseBrandFor(admin, context.caseId)
  const adminUrl = brandUrl("gln", `/admin/cases/${context.caseId}?tab=people`)
  const detail = cleanDetail(opts.detail)
  const { html, text } = renderEmail({
    brand: "gln",
    eyebrow: delayed ? "Delivery warning" : "Action required",
    heading: `${title}: ${context.referenceName}`,
    paragraphs: [
      `${context.applicantName}'s reference invitation to ${context.referenceName}${context.referenceEmail ? ` (${context.referenceEmail})` : ""} ${delayed ? "has not received a delivery confirmation" : "could not be delivered"}.`,
      detail ? `Provider detail: ${detail}` : "Please verify the address and use Resend, Copy link, or another contact method from the case.",
      `Case brand: ${BRANDS[caseBrand].name}.`,
    ],
    cta: { label: "Open the case →", url: adminUrl },
    recipientReason: "You received this operational alert because a reference invitation needs attention.",
  })
  await sendEmail({
    brand: "gln",
    to: BRANDS.gln.supportEmail,
    subject: `${title} — ${context.applicantName} / ${context.referenceName}`,
    html,
    text,
  })

  await admin.from("activity_log").insert({
    actor: null,
    action: "reference.email_delivery_alerted",
    case_id: context.caseId,
    entity: "reference_request",
    entity_id: context.requestId,
    detail: {
      alert_key: alertKey,
      delayed,
      reference_name: context.referenceName,
    },
  })
  return true
}

export async function recordReferenceDelivery(
  admin: DB,
  requestId: string,
  status: ReferenceDeliveryStatus,
  opts: {
    providerEmailId?: string | null
    occurredAt?: string
    detail?: string | null
    alertKey?: string
  } = {}
): Promise<{ matched: boolean; alerted: boolean }> {
  const { data: current } = await admin
    .from("reference_requests")
    .select("id, email_delivery_status, resend_email_id")
    .eq("id", requestId)
    .maybeSingle()
  if (!current) return { matched: false, alerted: false }

  const currentStatus = current.email_delivery_status as ReferenceDeliveryStatus
  const sameAttempt = !opts.providerEmailId || !current.resend_email_id || opts.providerEmailId === current.resend_email_id
  if (!sameAttempt) return { matched: false, alerted: false }

  // Delivery events are not guaranteed to arrive in order. Never let a late
  // "sent" or "delayed" event replace a confirmed delivery or raise a stale
  // warning after the recipient has already received the message.
  if (statusRank[status] < statusRank[currentStatus]) {
    return { matched: true, alerted: false }
  }

  await admin
    .from("reference_requests")
    .update({
      email_delivery_status: status,
      email_delivery_updated_at: opts.occurredAt ?? new Date().toISOString(),
      email_delivery_detail: cleanDetail(opts.detail),
    })
    .eq("id", requestId)

  if (!REFERENCE_DELIVERY_PROBLEMS.includes(status as (typeof REFERENCE_DELIVERY_PROBLEMS)[number])) {
    return { matched: true, alerted: false }
  }
  const context = await contextForRequest(admin, requestId)
  if (!context) return { matched: true, alerted: false }
  const alerted = await alertOnce(admin, context, opts.alertKey ?? `${opts.providerEmailId ?? requestId}:${status}`, {
    delayed: status === "delayed",
    detail: opts.detail,
  })
  return { matched: true, alerted }
}

export async function recordReferenceDeliveryByProviderId(
  admin: DB,
  providerEmailId: string,
  status: ReferenceDeliveryStatus,
  opts: { occurredAt?: string; detail?: string | null } = {}
) {
  const { data: request } = await admin
    .from("reference_requests")
    .select("id")
    .eq("resend_email_id", providerEmailId)
    .maybeSingle()
  if (!request) return { matched: false, alerted: false }
  return recordReferenceDelivery(admin, request.id, status, {
    providerEmailId,
    occurredAt: opts.occurredAt,
    detail: opts.detail,
    // Resend can retry or emit the same delivery state more than once. Keying
    // alerts by the provider message and state keeps those events idempotent.
    alertKey: `${providerEmailId}:${status}`,
  })
}

/**
 * Backstop for a missing webhook or a provider event that never arrives. The
 * hourly cron flags accepted/sent messages with no delivery confirmation after
 * one hour. One reminder_log row per provider id prevents duplicate notices.
 */
export async function auditUnconfirmedReferenceDeliveries(admin: DB, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 60 * 60 * 1000).toISOString()
  const { data: pending } = await admin
    .from("reference_requests")
    .select("id, resend_email_id")
    .in("email_delivery_status", ["accepted", "scheduled", "sent"])
    // Historical rows predate provider-id tracking, so their delivery cannot
    // be audited. Only warn on new attempts that can be reconciled to Resend.
    .not("resend_email_id", "is", null)
    .lt("email_last_attempt_at", cutoff)
    .is("revoked_at", null)

  let alerted = 0
  for (const request of pending ?? []) {
    const context = await contextForRequest(admin, request.id)
    if (!context) continue
    if (
      await alertOnce(admin, context, `${request.resend_email_id ?? request.id}:unconfirmed`, {
        delayed: true,
        detail: "No delivery confirmation was received within one hour.",
      })
    ) {
      alerted++
    }
  }
  return alerted
}

export function referenceDeliveryIsProblem(status: string | null | undefined): boolean {
  return REFERENCE_DELIVERY_PROBLEMS.includes(status as (typeof REFERENCE_DELIVERY_PROBLEMS)[number])
}

export function referenceDeliveryIsHardFailure(status: string | null | undefined): boolean {
  return hardFailures.has(status as ReferenceDeliveryStatus)
}
