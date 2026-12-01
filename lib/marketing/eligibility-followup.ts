import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { BRANDS, type BrandKey } from "@/config/brands"
import { EMAIL_ENABLED, sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"

type DB = SupabaseClient<Database>

const CAMPAIGN_KEY = "eligibility_initial_followup_v1"

export type EligibilityFollowupResult =
  | { status: "sent"; providerId: string | null }
  | { status: "failed"; reason: "delivery_disabled" | "delivery_error" }
  | { status: "duplicate" }
  | { status: "skipped"; reason: "brand_disabled" | "invalid_email" }

const isPlaceholder = (email: string) => /@example\.(com|org|net)$/i.test(email.trim())

function followupCopy(brand: BrandKey, firstName: string) {
  const config = BRANDS[brand]
  return {
    subject: `Your next step with ${config.name}`,
    heading: `Your next step is ready, ${firstName}`,
    paragraphs: [
      "Thank you for completing our NYC gun-license eligibility questionnaire.",
      "We help organize the application process, identify the documents and forms your license path requires, review uploads for completeness and readability, track your progress, and help coordinate references and required training.",
      "Create your account to choose the service option that works best for you and begin your guided checklist. If you have questions before signing up, reply to this email or call us.",
    ],
  }
}

async function deliverClaimedFollowup(
  admin: DB,
  outreachId: string,
  input: { email: string; firstName: string; brand: BrandKey },
): Promise<EligibilityFollowupResult> {
  const config = BRANDS[input.brand]
  const copy = followupCopy(input.brand, input.firstName)
  const signupUrl = `${config.appOrigin}/auth/sign-up`
  const { html, text } = renderEmail({
    brand: input.brand,
    preheader: copy.subject,
    eyebrow: "Your next step",
    heading: copy.heading,
    paragraphs: copy.paragraphs,
    cta: { label: "Create your account", url: signupUrl },
    footnote: `Advertisement — this is a one-time follow-up to the eligibility request you submitted. Questions? ${config.contact.phone || config.supportEmail}`,
    recipientReason: `You received this one-time message because you submitted an eligibility request to ${config.name}.`,
    unsubscribeUrl: `mailto:${config.supportEmail}?subject=Do%20not%20contact`,
    mailingAddress: config.contact.address,
  })
  const result = await sendEmail({
    brand: input.brand,
    to: input.email,
    subject: copy.subject,
    html,
    text,
  })

  if (result.skipped || "error" in result) {
    const reason = result.skipped ? "delivery_disabled" : "delivery_error"
    await admin
      .from("legacy_lead_outreach")
      .update({ status: "failed", failure_reason: reason })
      .eq("id", outreachId)
    return { status: "failed", reason }
  }

  await admin
    .from("legacy_lead_outreach")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      resend_email_id: result.id ?? null,
      failure_reason: null,
    })
    .eq("id", outreachId)
  return { status: "sent", providerId: result.id ?? null }
}

/**
 * Send the one message promised by the eligibility result screen. This is not
 * an ongoing subscription: the unique campaign claim prevents repeat sends,
 * and every attempt remains visible to staff in legacy_lead_outreach.
 */
export async function sendEligibilityFollowup(
  admin: DB,
  input: {
    clientId: string
    email: string
    firstName: string
    brand: BrandKey
  },
): Promise<EligibilityFollowupResult> {
  if (!BRANDS[input.brand].features.marketingEmails) {
    return { status: "skipped", reason: "brand_disabled" }
  }
  if (!input.email.trim() || isPlaceholder(input.email)) {
    return { status: "skipped", reason: "invalid_email" }
  }

  const { data: claimed, error } = await admin
    .from("legacy_lead_outreach")
    .insert({
      client_id: input.clientId,
      email: input.email.trim().toLowerCase(),
      source: "eligibility_quiz",
      campaign_key: CAMPAIGN_KEY,
      status: "queued",
    })
    .select("id")
    .maybeSingle()

  // The table's unique (client_id, campaign_key) constraint is the idempotency
  // lock. A repeated quiz submission must not send the same message twice.
  if (error || !claimed) return { status: "duplicate" }
  return deliverClaimedFollowup(admin, claimed.id, input)
}

/** Retry only messages that were safely claimed but could not be delivered. */
export async function retryEligibilityFollowups(admin: DB) {
  if (!EMAIL_ENABLED) return { enabled: false, retried: 0, sent: 0, failed: 0 }

  const { data: rows, error } = await admin
    .from("legacy_lead_outreach")
    .select("id, client_id, email")
    .eq("campaign_key", CAMPAIGN_KEY)
    .eq("status", "failed")
    .eq("failure_reason", "delivery_disabled")
    .order("created_at", { ascending: true })
    .limit(50)
  if (error) throw error

  let retried = 0
  let sent = 0
  let failed = 0
  for (const row of rows ?? []) {
    const { data: client } = await admin
      .from("clients")
      .select("full_name, signup_brand, profile_id, eligibility")
      .eq("id", row.client_id)
      .maybeSingle()
    if (!client || client.profile_id || client.signup_brand !== "gln") continue

    const eligibility = (client.eligibility ?? {}) as Record<string, unknown>
    if (eligibility.convictions === "yes" || eligibility.history === "yes") continue

    retried++
    const firstName = client.full_name.trim().split(/\s+/)[0] || "there"
    const result = await deliverClaimedFollowup(admin, row.id, {
      email: row.email,
      firstName,
      brand: client.signup_brand,
    })
    if (result.status === "sent") sent++
    else failed++
  }

  return { enabled: true, retried, sent, failed }
}
