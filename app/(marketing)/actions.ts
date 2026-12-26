"use server"

import { z } from "zod"
import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"
import { rateLimit, clientIpFrom } from "@/lib/rate-limit"
import { honeypotTripped } from "@/lib/honeypot"
import { notifyFormspree } from "@/lib/formspree"
import { BRANDS } from "@/config/brands"
import { getRequestBrandKey } from "@/lib/brand/server"
import { loadOpenDays } from "@/lib/consult-availability"
import { isOpen } from "@/lib/consult-slots"
import { newYorkTime } from "@/lib/consult-time"
import { sendConsultConfirmation } from "@/lib/marketing/consult-confirmation"
import { formatDateTime } from "@/lib/format"
import { hasPhoneDigits, PHONE_MESSAGE } from "@/lib/eligibility/phone"
import { sendEligibilityFollowup } from "@/lib/marketing/eligibility-followup"
import { describeFound } from "@/lib/lead-source"
import { readFound, recordFound } from "@/lib/lead-source-server"

export type LeadState = {
  ok?: boolean
  error?: string
  /** The time they chose went to someone else while they were typing. */
  taken?: boolean
  /** A confirmation went to their email. */
  emailed?: boolean
}

const leadSchema = z.object({
  name: z.string().min(2, "Please enter your name"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().optional(),
  borough: z.string().optional(),
  track: z.enum(["resident", "business", "non_resident"]).default("resident"),
  message: z.string().optional(),
  source: z.string().default("contact"),
  eligibility: z.string().optional(), // JSON string from the quiz
  consultAt: z.string().optional(), // New York date and time, from the booking form
})

/**
 * Public lead capture (eligibility quiz, contact, book-a-consult). Runs with the
 * service-role client because anonymous visitors cannot insert under RLS. Creates
 * a client + case at the Lead stage, a follow-up task, optional consult
 * appointment, an audit entry, and a stubbed staff notification.
 */
export async function captureLead(
  _prev: LeadState,
  formData: FormData
): Promise<LeadState> {
  // V3-P0.5 — honeypot: real users never see or fill it. Pretend success
  // so bots don't learn they were filtered.
  if (honeypotTripped(formData)) return { ok: true }

  // V3-P0.5 — per-IP brake on this unauthenticated, row-creating action.
  const ip = clientIpFrom(await headers())
  if (!await rateLimit(`lead:${ip}`, 5)) {
    return { error: "Too many submissions — please wait a minute and try again." }
  }

  const parsed = leadSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    borough: formData.get("borough") ?? "",
    track: (formData.get("track") as string) || "resident",
    message: formData.get("message") ?? "",
    source: (formData.get("source") as string) || "contact",
    eligibility: formData.get("eligibility") ?? undefined,
    consultAt: formData.get("consultAt") ?? undefined,
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }
  const v = parsed.data
  const consultAt = v.consultAt ? newYorkTime(v.consultAt) : null
  if (v.consultAt && !consultAt) return { error: "Choose a date and time for your call." }
  if ((v.source === "eligibility_quiz" || v.source === "book") && !hasPhoneDigits(v.phone ?? "")) return { error: PHONE_MESSAGE }
  if (v.source === "book") {
    if (!consultAt) return { error: "Choose a date and time for your call." }
    const open = await loadOpenDays().catch(() => null)
    if (!open) return { error: "We can’t reach our calendar right now. Please call us, or send a message instead." }
    if (!isOpen(open, v.consultAt!)) return { taken: true, error: "That time was just taken. Please pick another." }
  }
  const admin = createAdminClient()
  const requestBrand = await getRequestBrandKey()
  const leadSource = requestBrand === "fl" ? `fl:${v.source}` : v.source

  let eligibility: Record<string, unknown> = {}
  if (v.eligibility) {
    try {
      eligibility = JSON.parse(v.eligibility)
    } catch {
      // ignore malformed
    }
  }

  // Reuse an unclaimed lead with the same email so re-submitting the quiz (or
  // coming back later) doesn't pile up duplicate records.
  let existingQuery = admin
    .from("clients")
    .select("id")
    .eq("signup_brand", requestBrand)
    .is("profile_id", null)
    .order("created_at", { ascending: false })
    .limit(1)
  existingQuery = v.source === "armed_guard_interest" ? existingQuery.eq("email", v.email) : existingQuery.ilike("email", v.email)
  const { data: existing } = await existingQuery.maybeSingle()

  // Someone who ALREADY HAS AN ACCOUNT (a claimed client) submitting this public
  // form must NOT spawn a duplicate client + lead case — that's how an applicant
  // ends up with two cases, and a trainer/consultant can get assigned to the empty
  // one by mistake. Attach the inquiry to their existing case, and never overwrite
  // a real account's record from an unauthenticated form.
  let claimedQuery = admin
    .from("clients")
    .select("id")
    .not("profile_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
  claimedQuery = v.source === "armed_guard_interest" ? claimedQuery.eq("email", v.email) : claimedQuery.ilike("email", v.email)
  const { data: claimed } = await claimedQuery.maybeSingle()

  const clientFields = {
    full_name: v.name,
    email: v.email,
    phone: v.phone || null,
    borough: v.borough || null,
    track: v.track,
    current_stage: "lead" as const,
    lead_source: leadSource,
    signup_brand: requestBrand,
    eligibility: eligibility as never,
  }

  let client: { id: string }
  if (claimed?.id) {
    // Existing account — attach the inquiry to it, never update it from here.
    client = claimed
  } else if (existing?.id && v.source === "armed_guard_interest") {
    // A public guard inquiry must not overwrite a pre-existing lead's contact
    // or eligibility information. The new inquiry remains in its staff task.
    client = existing
  } else if (existing?.id) {
    const { data, error } = await admin.from("clients").update(clientFields).eq("id", existing.id).select("id").single()
    if (error || !data) return { error: error?.message ?? "Could not save your details" }
    client = data
  } else {
    const { data, error } = await admin.from("clients").insert(clientFields).select("id").single()
    if (error || !data) return { error: error.message }
    client = data
  }

  // Reuse the client's existing case (oldest, the real one). A claimed account
  // always has one, so no new case is ever created for them; only a brand-new
  // unclaimed lead gets a fresh lead case.
  const { data: existingCase } = await admin
    .from("cases")
    .select("id")
    .eq("client_id", client.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()
  const kase =
    existingCase ??
    (claimed
      ? null
      : (
          await admin
            .from("cases")
            .insert({ client_id: client.id, stage: "lead", status: "active", brand: requestBrand })
            .select("id")
            .single()
        )
          .data)

  // Do not guess the licence category from a marketing inquiry. If this lead
  // creates an account, the applicant chooses the legal path before a checklist
  // is materialized.

  const { data: leadTask } = await admin.from("tasks").insert({
    case_id: kase?.id ?? null,
    title: `New lead: ${v.name}`,
    description: v.message || `Source: ${leadSource}`,
    priority: 1,
    status: "open",
  }).select("id").maybeSingle()

  let emailed = false
  if (consultAt) {
    const { data: call, error } = await admin
      .from("appointments")
      .insert({
        case_id: kase?.id ?? null,
        client_id: client.id,
        type: "consult",
        scheduled_at: consultAt.toISOString(),
        location: "Phone",
        notes: v.message || null,
      })
      .select("id")
      .single()
    // Never tell someone a call is booked when it isn't on the calendar.
    if (error || !call) return { error: "We couldn’t save that time. Please try again, or call us." }
    emailed = await sendConsultConfirmation({ brand: requestBrand, id: call.id, name: v.name, email: v.email, phone: v.phone ?? "", local: v.consultAt!, at: consultAt }).catch(() => false)
  }

  await admin.from("activity_log").insert({
    case_id: kase?.id ?? null,
    client_id: client.id,
    action: "lead.captured",
    entity: "client",
    entity_id: client.id,
    detail: { source: leadSource, brand: requestBrand } as never,
  })
  const found = await readFound()
  await recordFound(admin, found, { clientId: client.id, caseId: kase?.id ?? null, via: leadSource, returning: !!(claimed || existing) })

  // Email the submission to the business inbox. Formspree works today (no key);
  // sendEmail stays as a second channel that lights up when RESEND_API_KEY is set.
  await notifyFormspree(leadSource, {
    name: v.name,
    email: v.email,
    phone: v.phone,
    borough: v.borough,
    track: v.track,
    message: v.message,
    found_us_through: found ? describeFound(found) : undefined,
    consult_time: consultAt ? `${formatDateTime(consultAt)} (New York)` : undefined,
  })
  const { html, text } = renderEmail({
    brand: requestBrand,
    eyebrow: "New lead",
    heading: v.name,
    paragraphs: [
      `${v.email}${v.phone ? ` · ${v.phone}` : ""}`,
      `Source: ${leadSource}`,
      ...(found ? [`Found us through: ${describeFound(found)}`] : []),
      ...(consultAt ? [`Asked for a call: ${formatDateTime(consultAt)} (New York)`] : []),
      ...(v.message ? [v.message] : []),
    ],
    recipientReason: `Internal lead notification from the ${BRANDS[requestBrand].name} site.`,
  })
  await sendEmail({
    brand: requestBrand,
    to: BRANDS[requestBrand].supportEmail,
    subject: `New ${BRANDS[requestBrand].name} lead: ${v.name} (${v.source})`,
    html,
    text,
  })

  // The result screen promises a follow-up. For clean, unclaimed GLN
  // eligibility leads, send that single message automatically and audit it.
  // Attorney-review answers stay on the human review path, and existing account
  // holders remain in their normal portal communication flow.
  const needsAttorneyReview = eligibility.convictions === "yes" || eligibility.history === "yes"
  if (
    v.source === "eligibility_quiz" &&
    requestBrand === "gln" &&
    !claimed?.id &&
    !needsAttorneyReview
  ) {
    const firstName = v.name.trim().split(/\s+/)[0] || "there"
    const followup = await sendEligibilityFollowup(admin, {
      clientId: client.id,
      email: v.email,
      firstName,
      brand: requestBrand,
    })
    if (followup.status === "failed" && leadTask?.id) {
      await admin
        .from("tasks")
        .update({
          title: `Follow up with new lead: ${v.name}`,
          description: `${v.message || `Source: ${leadSource}`}\nAutomatic email: ${followup.reason.replaceAll("_", " ")}.`,
          priority: 2,
        })
        .eq("id", leadTask.id)
    }
  }

  return { ok: true, emailed }
}
