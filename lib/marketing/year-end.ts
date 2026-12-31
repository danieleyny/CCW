import "server-only"
import { BRANDS } from "@/config/brands"
import { EMAIL_ENABLED, sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"
import { getPackageForBrand } from "@/lib/packages"
import { createAdminClient } from "@/lib/supabase/admin"
import { STRIPE_ENABLED, getStripe } from "@/lib/stripe"
import { campaignLabel, mailingDue, yearEnd } from "@/lib/year-end"

type DB = ReturnType<typeof createAdminClient>

export function campaignEmail(mailingAddress: string) {
  const subject = "Today only: 50% off Full Concierge with CCW50"
  return {
    subject,
    ...renderEmail({
      brand: "gln",
      heading: "Save $500 on Full Concierge",
      preheader: "Use CCW50 before midnight New York time on December 31.",
      paragraphs: [
        "Get help organizing your documents, checking your application and preparing to submit it yourself. Today, Full Concierge is $500 instead of $1,000.",
        "Sign in and choose your license type if prompted. At checkout, select “Have an access code?” and enter CCW50. Check that your total is $500 before paying.",
        "The offer ends tonight, December 31, 2026, at 11:59 PM New York time. The discount applies only to our service fee.",
      ],
      cta: { label: "Go to Full Concierge checkout", url: "https://gunlicensenyc.com/portal/enroll?package=full_concierge" },
      footnote: "Advertisement from Gun License NYC. Reply UNSUBSCRIBE to stop marketing emails.",
      recipientReason: "You signed up for Gun License NYC updates.",
      unsubscribeUrl: "mailto:" + BRANDS.gln.supportEmail + "?subject=Unsubscribe",
      mailingAddress,
    }),
  }
}

// Use affirmative marketing consent only. Never infer it from a portal account.
async function eligible(db: DB, clientId: string, email: string) {
  if (/test|demo|example\.|qa\+|gunlicensenyc|@ccw\.|@carrypath|danieleyny/i.test(email)) return false
  const { data: client } = await db.from("clients").select("profile_id")
    .eq("id", clientId).eq("signup_brand", "gln").eq("email", email).maybeSingle()
  if (!client?.profile_id) return false
  const [profile, auth, cases, payments, subscribers, contacts] = await Promise.all([
    db.from("profiles").select("role").eq("id", client.profile_id).single(),
    db.auth.admin.getUserById(client.profile_id),
    db.from("cases").select("id,brand,status,is_demo").eq("client_id", clientId),
    db.from("payments").select("status,paid_at").eq("client_id", clientId).eq("package_key", "full_concierge"),
    db.from("subscribers").select("unsubscribed_at").eq("email", email),
    db.from("marketing_contacts").select("unsubscribed_at,suppressed_at").eq("email", email),
  ])
  const user = auth.data.user
  if (profile.data?.role !== "client" || !user?.email_confirmed_at || user.deleted_at ||
      user.email?.toLowerCase() !== email.toLowerCase()) return false
  if (!cases.data || cases.data.some(c => c.is_demo) ||
      !cases.data.some(c => c.brand === "gln" && c.status === "active")) return false
  if (!payments.data || payments.data.some(p => p.status === "paid" || p.paid_at)) return false
  if (!subscribers.data || subscribers.data.some(s => s.unsubscribed_at) ||
      !contacts.data?.length || contacts.data.some(c => c.unsubscribed_at || c.suppressed_at)) return false
  const holds = await db.from("activity_log").select("id").in("case_id", cases.data.map(c => c.id))
    .eq("action", "intake.attorney_review_required").limit(1)
  return holds.data?.length === 0
}

async function sendOffer(address: string) {
  if (!EMAIL_ENABLED || !process.env.EMAIL_FROM || !STRIPE_ENABLED) throw new Error("Campaign unavailable")
  const db = createAdminClient()
  const pkg = await getPackageForBrand(db, "full_concierge", "gln")
  if (pkg?.priceCents !== 100000) throw new Error("Campaign price mismatch")
  const { data } = await db.from("marketing_contacts").select("id,client_id,email")
    .eq("brand", "gln").not("consented_at", "is", null)
    .is("suppressed_at", null).is("unsubscribed_at", null)
  if (!data) throw new Error("Audience unavailable")
  let sent = 0
  for (const contact of data) {
    if (!contact.client_id || !(await eligible(db, contact.client_id, contact.email)) || !mailingDue()) continue
    // Unique (marketing_contact_id, campaign_key) prevents duplicate cron deliveries.
    const claim = await db.from("marketing_email_log").insert({
      marketing_contact_id: contact.id, campaign_key: campaignLabel,
    }).select("id").single()
    if (claim.error?.code === "23505") continue
    if (!claim.data) throw new Error("Campaign claim failed")
    const result = await sendEmail({ brand: "gln", to: contact.email, ...campaignEmail(address) })
    const id = "id" in result && result.id
    const logged = await db.from("marketing_email_log").update(id
      ? { status: "sent", resend_email_id: id, sent_at: new Date().toISOString() }
      : { status: "failed", failure_reason: "provider_error" }).eq("id", claim.data.id)
    if (logged.error || !id) throw new Error("Campaign delivery failed")
    sent++
  }
  return { sent }
}

export async function runYearEnd() {
  const address = process.env.CCW50_MAILING_ADDRESS
  if (process.env.VERCEL_ENV !== "production" || !address) return
  const now = Date.now()
  if (mailingDue(now)) return sendOffer(address)
  if (now < yearEnd || now >= yearEnd + 30 * 60000) return
  const stripe = getStripe()
  if (!stripe) throw new Error("Checkout unavailable")
  let expired = 0
  for await (const session of stripe.checkout.sessions.list({
    status: "open", created: { gte: yearEnd / 1000 - 3600 }, limit: 100,
  })) {
    const m = session.metadata
    if (m?.discount_code_label === campaignLabel && m.brand === "gln" &&
        m.package_key === "full_concierge" && session.amount_total === 50000) {
      try {
        await stripe.checkout.sessions.expire(session.id)
        expired++
      } catch {
        console.error("[year-end] could not expire session")
      }
    }
  }
  return { expired }
}
