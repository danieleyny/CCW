/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse, type NextRequest } from "next/server"
import type Stripe from "stripe"
import { getStripe, STRIPE_ENABLED } from "@/lib/stripe"
import { createAdminClient } from "@/lib/supabase/admin"
import { maybeAdvanceStage } from "@/lib/cases/advance"
import { autoAssignConciergeAgent } from "@/lib/concierge/assign"
import { getTrainingStripe, trainingStripeEnabled } from "@/lib/training/server"
import { sendTrainingPaidEmails } from "@/lib/training/email"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"
import { BRANDS } from "@/config/brands"
import { brandUrl } from "@/lib/brand/origin"
import { ARMED_GUARD_PACKAGE_KEY, verifyGuardPayment } from "@/lib/armed-guard/checkout"

/**
 * Stripe webhook handler — scaffolded behind the STRIPE_ENABLED flag. When
 * disabled it returns 503 so the app builds and runs without Stripe keys.
 * Phase 4 expands the event handling (checkout.session.completed, refunds, …).
 */
export async function POST(request: NextRequest) {
  const primaryStripe = getStripe()
  const trainingStripe = await getTrainingStripe()
  const stripe = primaryStripe ?? trainingStripe
  if ((!STRIPE_ENABLED && !trainingStripeEnabled()) || !stripe) {
    return NextResponse.json({ error: "Stripe is not enabled" }, { status: 503 })
  }

  const signature = request.headers.get("stripe-signature")
  const body = await request.text()
  if (!signature) {
    return NextResponse.json({ error: "Missing webhook signature" }, { status: 400 })
  }
  let event: Stripe.Event | undefined
  for (const candidate of [
    { client: primaryStripe, secret: process.env.STRIPE_WEBHOOK_SECRET },
    { client: trainingStripe, secret: process.env.TRAINING_STRIPE_WEBHOOK_SECRET },
  ]) {
    if (!candidate.client || !candidate.secret) continue
    try {
      event = candidate.client.webhooks.constructEvent(body, signature, candidate.secret)
      break
    } catch {
      // Try the other configured endpoint secret before rejecting the request.
    }
  }
  if (!event) {
    console.error("[stripe] signature verification failed")
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
  }

  const supabase = createAdminClient()
  // The generated database types intentionally lag the just-added training
  // migration during rollout; keep the privileged training branch isolated.
  const trainingDb = supabase as any

  // Guard fulfillment is deliberately processed before the legacy event ledger:
  // that ledger records receipt before side effects and would otherwise swallow
  // a retried event after a temporary database failure. The guard RPC itself
  // locks rows and is idempotent, so a 500 can safely trigger a Stripe retry.
  if (["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed"].includes(event.type)) {
    const session = event.data.object as Stripe.Checkout.Session
    if (session.metadata?.package_key === ARMED_GUARD_PACKAGE_KEY) {
      const paymentId = session.metadata.payment_id
      if (!paymentId) return NextResponse.json({ error: "Missing guard payment id" }, { status: 400 })
      const { data: payment, error: paymentError } = await supabase.from("payments")
        .select("id, case_id, client_id, amount_cents, brand, package_key, stripe_session_id, status")
        .eq("id", paymentId).maybeSingle()
      if (paymentError) return NextResponse.json({ error: "Payment lookup failed" }, { status: 500 })
      const { data: enrollment, error: enrollmentError } = await supabase.from("armed_guard_enrollments")
        .select("id, case_id, client_id").eq("payment_id", paymentId).maybeSingle()
      if (enrollmentError) return NextResponse.json({ error: "Enrollment lookup failed" }, { status: 500 })
      if (!payment || !enrollment || payment.case_id !== enrollment.case_id || payment.client_id !== enrollment.client_id) {
        console.error("[armed-guard] webhook payment/enrollment mismatch")
        return NextResponse.json({ error: "Enrollment mismatch" }, { status: 400 })
      }
      if (event.type === "checkout.session.async_payment_failed") {
        if (session.id !== payment.stripe_session_id || session.metadata.case_id !== enrollment.case_id ||
            session.metadata.client_id !== enrollment.client_id || session.metadata.brand !== "gln") {
          return NextResponse.json({ error: "Failed payment mismatch" }, { status: 400 })
        }
        if (payment.status === "paid") return NextResponse.json({ received: true })
        const failed = await supabase.from("armed_guard_enrollments").update({ status: "review" })
          .eq("id", enrollment.id).in("status", ["pending", "checkout_started"])
        if (failed.error) return NextResponse.json({ error: "Could not record failed payment" }, { status: 500 })
        // Keep the case locked. A person must reconcile before any new attempt;
        // no success or confirmation is shown to the applicant.
        const title = "Review failed armed-guard payment"
        const { data: existing } = await supabase.from("tasks").select("id").eq("case_id", enrollment.case_id)
          .eq("title", title).eq("status", "open").limit(1).maybeSingle()
        if (!existing) {
          const { error } = await supabase.from("tasks").insert({ case_id: enrollment.case_id, title,
            description: "Stripe reported that the guard payment failed. Check payment status before offering another checkout.", priority: 1, status: "open" })
          if (error) return NextResponse.json({ error: "Could not record failed payment" }, { status: 500 })
        }
        return NextResponse.json({ received: true })
      }
      if (session.payment_status === "unpaid") return NextResponse.json({ received: true, pending: true })
      const verified = verifyGuardPayment({
        paymentId: payment.id, caseId: enrollment.case_id, clientId: enrollment.client_id,
        sessionId: session.id, expectedSessionId: payment.stripe_session_id ?? "",
        packageKey: payment.package_key, brand: payment.brand, amountCents: session.amount_total ?? -1,
        expectedAmountCents: payment.amount_cents, paymentStatus: session.payment_status,
        currency: session.currency, metadata: session.metadata,
      })
      if (!verified.accepted) {
        console.error("[armed-guard] payment verification failed", verified.reason)
        const title = "URGENT: review armed-guard payment mismatch"
        const { data: existing } = await supabase.from("tasks").select("id").eq("case_id", enrollment.case_id)
          .eq("title", title).eq("status", "open").limit(1).maybeSingle()
        if (!existing) {
          const { error } = await supabase.from("tasks").insert({ case_id: enrollment.case_id, title,
            description: "Stripe reported a payment that did not match the expected guard enrollment. Reconcile the payment before granting access.", priority: 1, status: "open" })
          if (error) return NextResponse.json({ error: "Could not record mismatch" }, { status: 500 })
        }
        const review = await supabase.from("armed_guard_enrollments").update({ status: "review" })
          .eq("id", enrollment.id).in("status", ["pending", "checkout_started"])
        if (review.error) return NextResponse.json({ error: "Could not record review" }, { status: 500 })
        return NextResponse.json({ received: true, review: true })
      }
      const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? ""
      const { error } = await supabase.rpc("fulfill_guard_payment", { p_payment_id: payment.id, p_session_id: session.id, p_payment_intent: intent })
      if (error) {
        console.error("[armed-guard] fulfillment failed", error.code)
        return NextResponse.json({ error: "Fulfillment failed" }, { status: 500 })
      }
      try {
        await maybeAdvanceStage(supabase, enrollment.case_id, "signed_up_paid", "armed_guard.payment_confirmed")
        await autoAssignConciergeAgent(supabase, enrollment.case_id)
      } catch (error) {
        console.error("[armed-guard] post-payment routing failed", error instanceof Error ? error.name : "unknown")
        return NextResponse.json({ error: "Post-payment routing failed" }, { status: 500 })
      }
      return NextResponse.json({ received: true })
    }
  }

  // SEC-23 — idempotency ledger. Stripe delivers each event at-least-once (and
  // an attacker who replays a captured body can't pass signature verification,
  // but a legitimately-retried event must not re-run side effects). Record the
  // event id first; if it's already there, acknowledge and stop.
  const { error: dupErr } = await supabase.from("stripe_events").insert({ id: event.id, type: event.type })
  if (dupErr) {
    // Unique-violation → already processed. Any other error: log and continue
    // (don't drop a real event because the ledger insert hiccuped).
    if (dupErr.code === "23505") return NextResponse.json({ received: true, deduped: true })
    console.error("[stripe] event ledger insert failed:", dupErr.code)
  }

  /**
   * SEC-23 — amount reconciliation. Checkout/invoice amounts are set server-side
   * at creation, so a mismatch means tampering or a bug. We don't hard-fail (that
   * would strand a real payment on a units/rounding edge) but we surface it loudly
   * for reconciliation, and never advance the stage on a short payment.
   */
  async function amountMatches(paymentId: string, paidCents: number | null | undefined): Promise<boolean> {
    if (paidCents == null) return true
    const { data } = await supabase.from("payments").select("amount_cents").eq("id", paymentId).maybeSingle()
    if (!data) return true
    if (data.amount_cents !== paidCents) {
      console.error(`[stripe] AMOUNT MISMATCH payment=${paymentId} expected=${data.amount_cents} paid=${paidCents}`)
      return false
    }
    return true
  }

  async function reconcileCheckout(session: Stripe.Checkout.Session): Promise<void> {
    // Delayed methods emit checkout.session.completed while still unpaid. Never
    // grant access until Stripe says money actually succeeded; the later
    // async_payment_succeeded event re-enters this same idempotent function.
    if (session.payment_status === "unpaid") return

    const paymentId = session.metadata?.payment_id
    if (paymentId) {
      const amountOk = await amountMatches(paymentId, session.amount_total)
      const { data: payment } = await supabase
        .from("payments")
        .select("id, case_id, client_id, package_key, brand")
        .eq("id", paymentId)
        .maybeSingle()
      const metadataBrand = session.metadata?.brand ?? "gln"
      const brandOk = Boolean(payment && metadataBrand === payment.brand)
      if (payment && !brandOk) {
        console.error(
          `[stripe] BRAND MISMATCH payment=${paymentId} expected=${payment.brand} session=${metadataBrand}`
        )
        await supabase.from("activity_log").insert({
          case_id: payment.case_id,
          client_id: payment.client_id,
          action: "payment.brand_mismatch",
          entity: "payment",
          entity_id: payment.id,
          detail: { expected: payment.brand, received: metadataBrand, stripe_session_id: session.id },
        })
      }
      const { data: paid } = await supabase
        .from("payments")
        .update({
          status: "paid",
          paid_at: new Date().toISOString(),
          invoice_url: session.url ?? null,
          stripe_payment_intent:
            typeof session.payment_intent === "string" ? session.payment_intent : null,
        })
        .eq("id", paymentId)
        .select("case_id")
        .maybeSingle()
      if (paid?.case_id && amountOk && brandOk && payment) {
        if (session.metadata?.kind === "brand_upgrade") {
          const consentText = session.metadata.consent_text
          const consentedAt = session.metadata.consent_at
          const actor = session.metadata.actor_profile_id
          const caseMatches = session.metadata.case_id === payment.case_id
          if (
            payment.brand !== "gln" ||
            payment.package_key !== "full_concierge" ||
            !consentText ||
            !consentedAt ||
            !actor ||
            !payment.case_id ||
            !payment.client_id ||
            !caseMatches
          ) {
            console.error(`[stripe] invalid brand-upgrade metadata payment=${payment.id}`)
            await supabase.from("tasks").insert({
              case_id: payment.case_id,
              title: "URGENT: reconcile paid brand upgrade",
              description: `Stripe payment ${payment.id} succeeded, but its transfer metadata was incomplete or mismatched. Do not move the case until payment and consent are verified.`,
              priority: 3,
              status: "open",
            })
            return
          }

          const { data: client } = await supabase
            .from("clients")
            .select("profile_id, email, full_name")
            .eq("id", payment.client_id)
            .maybeSingle()
          const { data: transferId, error: transferError } = await supabase.rpc(
            "transfer_case_brand",
            {
              p_actor: actor,
              p_case_id: payment.case_id,
              p_consent_text: consentText,
              p_consented_at: consentedAt,
              p_payment_id: payment.id,
              p_reason: "upgrade_to_concierge",
              p_to: "gln",
            }
          )
          if (transferError) {
            console.error(`[stripe] brand transfer failed payment=${payment.id}:`, transferError.message)
            await supabase.from("tasks").insert({
              case_id: payment.case_id,
              title: "URGENT: reconcile paid brand upgrade",
              description: `Stripe payment ${payment.id} succeeded, but the case transfer failed. Error: ${transferError.message}`,
              priority: 3,
              status: "open",
            })
            return
          }

          await supabase.from("cases").update({ service_mode: "concierge" }).eq("id", payment.case_id)
          await autoAssignConciergeAgent(supabase, payment.case_id)
          await supabase.from("activity_log").insert({
            actor,
            case_id: payment.case_id,
            client_id: payment.client_id,
            action: "brand.upgraded",
            entity: "brand_transfer",
            entity_id: transferId,
            detail: { from: "fl", to: "gln", payment_id: payment.id },
          })
          if (client?.profile_id) {
            await supabase.from("notifications").insert({
              recipient: client.profile_id,
              case_id: payment.case_id,
              kind: "info",
              title: "Upgraded from Firearm License NYC",
              body: "Your case now continues with Gun License NYC and the Full Concierge team.",
              link: "/portal/concierge",
            })
          }
          if (client?.email) {
            const flConfirmation = renderEmail({
              brand: "fl",
              heading: "Your upgrade is confirmed",
              paragraphs: [
                "Your case, documents and messages now continue with Gun License NYC for Full Concierge support.",
                "Use the same email and password. You will sign in once on the Gun License NYC site.",
              ],
              cta: { label: "Continue to Gun License NYC", url: brandUrl("gln", "/auth/login") },
              recipientReason: "You received this because you upgraded your Firearm License NYC case.",
            })
            const glnWelcome = renderEmail({
              brand: "gln",
              heading: "Welcome to Full Concierge",
              paragraphs: [
                `Hi ${client.full_name || "there"}, your transferred case is ready with Gun License NYC.`,
                "Sign in with the same email and password. You still review and submit your own NYPD application; our team prepares and organizes the materials with you.",
              ],
              cta: { label: "Sign in to Gun License NYC", url: brandUrl("gln", "/auth/login") },
              recipientReason: "You received this because you requested an upgrade to Gun License NYC.",
            })
            await Promise.all([
              sendEmail({ brand: "fl", to: client.email, subject: "Your upgrade is confirmed", ...flConfirmation }),
              sendEmail({ brand: "gln", to: client.email, subject: `Welcome to ${BRANDS.gln.name} Full Concierge`, ...glnWelcome }),
            ])
          }
          return
        }
        if (payment.brand === "fl" && payment.package_key === "self_guided") {
          await supabase
            .from("cases")
            .update({ service_mode: "self_guided" })
            .eq("id", paid.case_id)
            .is("service_mode", null)
        }
        await maybeAdvanceStage(supabase, paid.case_id, "signed_up_paid", "payment.paid")
        if (payment.brand === "gln" && payment.package_key === "full_concierge") {
          await autoAssignConciergeAgent(supabase, paid.case_id)
        }
      }
    }

    // Marketplace booking deposit (Connect) — reconcile by booking_id.
    const bookingId = session.metadata?.booking_id
    if (bookingId) {
      const { data: deposit } = await supabase
        .from("payments")
        .update({
          status: "paid",
          paid_at: new Date().toISOString(),
          stripe_payment_intent:
            typeof session.payment_intent === "string" ? session.payment_intent : null,
        })
        .eq("booking_id", bookingId)
        .eq("status", "pending")
        .select("case_id")
        .maybeSingle()
      if (deposit?.case_id) {
        await maybeAdvanceStage(supabase, deposit.case_id, "training_scheduled", "booking.deposit_paid")
      }
    }
  }

  switch (event.type) {
    case "checkout.session.completed": {
      await reconcileCheckout(event.data.object)
      break
    }
    case "checkout.session.async_payment_succeeded": {
      await reconcileCheckout(event.data.object)
      break
    }
    case "checkout.session.async_payment_failed": {
      const session = event.data.object
      const paymentId = session.metadata?.payment_id
      if (paymentId) await supabase.from("payments").update({ status: "failed" }).eq("id", paymentId)
      const bookingId = session.metadata?.booking_id
      if (bookingId) {
        await supabase
          .from("payments")
          .update({ status: "failed" })
          .eq("booking_id", bookingId)
          .eq("status", "pending")
      }
      break
    }
    case "checkout.session.expired": {
      const session = event.data.object
      const paymentId = session.metadata?.payment_id
      if (paymentId) {
        const { data: payment } = await supabase
          .from("payments")
          .select("id, case_id, client_id")
          .eq("id", paymentId)
          .maybeSingle()
        if (payment) {
          await supabase.from("activity_log").insert({
            case_id: payment.case_id,
            client_id: payment.client_id,
            action: "payment.checkout_expired",
            entity: "payment",
            entity_id: payment.id,
            detail: { stripe_session_id: session.id },
          })
        }
      }
      break
    }
    case "account.updated": {
      // Connect account finished onboarding → enable payouts for that instructor.
      const acct = event.data.object
      const enabled = Boolean(acct.charges_enabled && acct.payouts_enabled)
      await supabase
        .from("instructors")
        .update({ payouts_enabled: enabled })
        .eq("stripe_connect_account_id", acct.id)
      break
    }
    case "payment_intent.succeeded": {
      const pi = event.data.object
      const registrationId = pi.metadata?.registrationId
      if (registrationId) {
        const { data: registration } = await trainingDb
          .from("training_registrations")
          .update({ status: "paid", paid_at: new Date().toISOString(), amount_cents: pi.amount_received })
          .eq("id", registrationId)
          .eq("stripe_payment_intent_id", pi.id)
          .eq("status", "pending_payment")
          .select("*")
          .maybeSingle()
        if (registration) {
          const { data: course } = await trainingDb
            .from("training_classes")
            .select("title,sessions,location_public,vendor_class_urls,vendor_access_code")
            .eq("id", (registration as { class_id: string }).class_id)
            .maybeSingle()
          if (course) {
            await sendTrainingPaidEmails({
              registration,
              course,
            })
          }
        }
        break
      }
      await supabase
        .from("payments")
        .update({ status: "paid", paid_at: new Date(pi.created * 1000).toISOString() })
        .eq("stripe_payment_intent", pi.id)
      break
    }
    case "payment_intent.payment_failed": {
      const pi = event.data.object
      await supabase.from("payments").update({ status: "failed" }).eq("stripe_payment_intent", pi.id)
      break
    }
    // ── Stripe Invoicing (admin-issued hosted invoices) ──────────────────────
    // All keyed on metadata.payment_id (set when the invoice was created),
    // falling back to stripe_invoice_id. Same idempotent update-by-key +
    // forward-only stage advance as the Checkout path — retries are harmless.
    case "invoice.finalized": {
      const invoice = event.data.object
      const paymentId = invoice.metadata?.payment_id
      const patch = {
        stripe_invoice_id: invoice.id,
        hosted_invoice_url: invoice.hosted_invoice_url ?? null,
      }
      if (paymentId) await supabase.from("payments").update(patch).eq("id", paymentId)
      else await supabase.from("payments").update(patch).eq("stripe_invoice_id", invoice.id)
      break
    }
    case "invoice.paid": {
      const invoice = event.data.object
      const paymentId = invoice.metadata?.payment_id
      const amountOk = paymentId ? await amountMatches(paymentId, invoice.amount_paid) : true
      const query = supabase
        .from("payments")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .select("case_id, brand, package_key")
      const { data: paid } = paymentId
        ? await query.eq("id", paymentId).maybeSingle()
        : await query.eq("stripe_invoice_id", invoice.id).maybeSingle()
      if (paid?.case_id && amountOk) {
        await maybeAdvanceStage(supabase, paid.case_id, "signed_up_paid", "invoice.paid")
        if (paid.brand === "gln" && paid.package_key === "full_concierge") {
          await autoAssignConciergeAgent(supabase, paid.case_id)
        }
      }
      break
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object
      const paymentId = invoice.metadata?.payment_id
      const q = supabase.from("payments").update({ status: "failed" })
      if (paymentId) await q.eq("id", paymentId)
      else await q.eq("stripe_invoice_id", invoice.id)
      break
    }
    default:
      // Unhandled event types are acknowledged so Stripe stops retrying.
      break
  }

  return NextResponse.json({ received: true })
}
