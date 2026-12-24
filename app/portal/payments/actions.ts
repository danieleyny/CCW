"use server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requireRole } from "@/lib/auth"
import { getStripe } from "@/lib/stripe"
import { findOrCreateCustomer } from "@/lib/stripe/invoicing"
import { brandUrl } from "@/lib/brand/origin"
import { BRANDS, type BrandKey } from "@/config/brands"

export type CheckoutResult = { url?: string; disabled?: boolean; error?: string }

/**
 * Start a Stripe Checkout session for an existing pending payment the client
 * owns. Returns { disabled:true } when Stripe isn't configured, so the UI can
 * show a graceful "invoice coming" state instead of failing.
 */
export async function payPending(paymentId: string): Promise<CheckoutResult> {
  await requireRole(["client"])
  const supabase = await createClient()

  const { data: payment } = await supabase
    .from("payments")
    .select("id, case_id, client_id, amount_cents, type, description, status, brand, package_key")
    .eq("id", paymentId)
    .maybeSingle() // RLS → only the client's own payment
  if (!payment) return { error: "Payment not found" }
  if (payment.status === "paid") return { error: "Already paid" }
  if (payment.package_key === "armed_guard") return { error: "Please use the armed-guard enrollment page to pay." }

  const stripe = getStripe()
  if (!stripe) return { disabled: true }

  // Attach a reusable Stripe Customer so receipts + saved details work. Best
  // effort (service-role justified: reads/writes the client's own stripe id).
  let customerId: string | undefined
  if (payment.client_id) {
    try {
      const admin = createAdminClient()
      const { data: client } = await admin
        .from("clients")
        .select("id, email, full_name, stripe_customer_id")
        .eq("id", payment.client_id)
        .single()
      if (client) customerId = await findOrCreateCustomer(admin, stripe, client)
    } catch (e) {
      console.error("[stripe] customer attach (payPending) failed:", e)
    }
  }

  const paymentBrand = payment.brand as BrandKey
  const brandConfig = BRANDS[paymentBrand]
  const metadata = {
    brand: paymentBrand,
    payment_id: payment.id,
    case_id: payment.case_id ?? "",
    package_key: payment.package_key ?? "",
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    ...(customerId ? { customer: customerId } : {}),
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: payment.description ?? `${brandConfig.displayName} ${payment.type}` },
          unit_amount: payment.amount_cents,
        },
        quantity: 1,
      },
    ],
    integration_identifier: "ccw_pending_hzrtpvwn",
    success_url: brandUrl(paymentBrand, "/portal/enroll?enrolled=1&session_id={CHECKOUT_SESSION_ID}"),
    cancel_url: brandUrl(paymentBrand, "/portal/payments?status=canceled"),
    metadata,
    payment_intent_data: {
      metadata,
      ...(brandConfig.stripeDescriptorSuffix
        ? { statement_descriptor_suffix: brandConfig.stripeDescriptorSuffix }
        : {}),
    },
  })

  // The session id belongs in stripe_session_id — NOT stripe_payment_intent
  // (that column is for the real `pi_…`, set by the webhook). Writing the
  // `cs_…` session id there broke PI-based reconciliation for this path.
  //
  // Service-role for THIS write: `payments` is staff-write-only under RLS, so a
  // client-session update silently no-ops. The row is the caller's own
  // (verified above), and we only stamp the session id we just created.
  await createAdminClient()
    .from("payments")
    .update({ stripe_session_id: session.id })
    .eq("id", payment.id)

  return { url: session.url ?? undefined }
}
