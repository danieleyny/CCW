"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { ensureClientCaseForProfile } from "@/lib/onboarding"
import { getMyCase } from "@/lib/portal"
import { getRequestBrandKey } from "@/lib/brand/server"
import { hasRecentOtp } from "@/lib/armed-guard/identity"
import { getStripe } from "@/lib/stripe"
import { brandUrl } from "@/lib/brand/origin"
import { ARMED_GUARD_PACKAGE_KEY, ARMED_GUARD_PRICE_CENTS } from "@/lib/armed-guard/checkout"

const selection = z.object({
  employer: z.string().trim().min(2).max(160),
  residence: z.enum(["nyc", "ny_outside", "outside_ny"]),
  employerSupport: z.enum(["yes", "no", "unsure"]),
  guardRegistration: z.enum(["yes", "no", "unsure"]),
  pistolLicense: z.enum(["yes", "no", "unsure"]),
})

export type GuardSetupState = { error?: string }

export async function prepareGuardEnrollment(_prev: GuardSetupState, form: FormData): Promise<GuardSetupState> {
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  const values = selection.safeParse(Object.fromEntries(form))
  if (!values.success) return { error: "Please complete each field." }
  const supabase = await createClient()
  const [{ data: userData }, { data: claims }] = await Promise.all([supabase.auth.getUser(), supabase.auth.getClaims()])
  if (!userData.user?.email || userData.user.id !== auth.userId || claims?.claims.sub !== auth.userId ||
      userData.user.phone || !hasRecentOtp(claims?.claims.amr)) {
    return { error: "For your security, please use the recent sign-in link sent to your email and try again." }
  }

  // Service-role use is restricted to provisioning the verified caller's own
  // case/payment; the RPC re-checks ownership and rejects existing work.
  const admin = createAdminClient()
  const email = userData.user.email.trim().toLowerCase()
  const { data: claimed } = await admin.from("clients").select("profile_id")
    .eq("email", email).not("profile_id", "is", null).limit(5)
  if (claimed?.some((row) => row.profile_id !== auth.userId)) {
    return { error: "An existing account needs review. Please contact our team before continuing." }
  }
  const { data: lead } = await admin.from("clients").select("full_name")
    .eq("email", email).eq("signup_brand", "gln").is("profile_id", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()
  try {
    await ensureClientCaseForProfile(admin, {
      profileId: auth.userId, email, fullName: lead?.full_name || auth.profile.full_name || email, brand: "gln", exactLeadEmail: true,
    })
  } catch {
    return { error: "We couldn't set up your account. Please contact our team." }
  }
  const kase = await getMyCase()
  if (!kase || kase.brand !== "gln") return { error: "We couldn't locate your Gun License NYC case." }
  const v = values.data
  const { error } = await admin.rpc("create_guard_enrollment", {
    p_profile_id: auth.userId, p_case_id: kase.id, p_employer_name: v.employer,
    p_residence: v.residence, p_employer_support: v.employerSupport,
    p_guard_registration: v.guardRegistration, p_pistol_license: v.pistolLicense,
  })
  if (error) return { error: "Your existing application needs a team review before guard enrollment. Please contact us." }
  redirect("/portal/armed-guard")
}

export async function startGuardCheckout(_prev: GuardSetupState): Promise<GuardSetupState> {
  void _prev
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  const supabase = await createClient()
  const { data: enrollment } = await supabase.from("armed_guard_enrollments")
    .select("id, case_id, client_id, payment_id, status").eq("profile_id", auth.userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (!enrollment?.payment_id) return { error: "Your guard enrollment is not ready yet." }
  if (enrollment.status === "review") return { error: "Your payment needs a team review. Please contact us." }
  const stripe = getStripe()
  if (!stripe) return { error: "Online payment is temporarily unavailable. Please contact our team." }
  const admin = createAdminClient()
  // The case and payment come from the caller's RLS-visible enrollment, never
  // browser inputs. Payment rows are staff-write-only; the service role is
  // needed to link the Stripe session created for this verified caller.
  const { data: payment } = await admin.from("payments")
    .select("id, case_id, client_id, amount_cents, currency, package_key, brand, status, stripe_session_id")
    .eq("id", enrollment.payment_id).maybeSingle()
  if (!payment || payment.case_id !== enrollment.case_id || payment.client_id !== enrollment.client_id ||
      payment.amount_cents !== ARMED_GUARD_PRICE_CENTS || payment.currency.toLowerCase() !== "usd" ||
      payment.package_key !== ARMED_GUARD_PACKAGE_KEY || payment.brand !== "gln") {
    return { error: "Your payment needs a team review. Please contact us." }
  }
  if (payment.status === "paid" || enrollment.status === "paid") redirect("/portal/armed-guard")
  if (payment.status !== "pending") return { error: "This payment needs review before another attempt. Please contact our team." }
  try {
    const previousSessionId = payment.stripe_session_id
    if (previousSessionId) {
      const existing = await stripe.checkout.sessions.retrieve(previousSessionId)
      if (existing.status === "open" && existing.url) redirect(existing.url)
      if (existing.status !== "expired") return { error: "Your payment is processing. Please check back shortly or contact our team." }
    }
    const metadata = { payment_id: payment.id, case_id: enrollment.case_id, client_id: enrollment.client_id, package_key: ARMED_GUARD_PACKAGE_KEY, brand: "gln" }
    const session = await stripe.checkout.sessions.create({
      mode: "payment", integration_identifier: "hosted_web_0002", customer_email: auth.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: ARMED_GUARD_PRICE_CENTS,
        product_data: { name: "Gun License NYC — Armed Guard application preparation", description: "Service fee. Government and training fees are separate." } } }],
      success_url: brandUrl("gln", "/portal/armed-guard?checkout=return"),
      cancel_url: brandUrl("gln", "/portal/armed-guard?checkout=canceled"),
      metadata, payment_intent_data: { metadata },
    }, { idempotencyKey: `armed_guard_${payment.id}_${previousSessionId ?? "initial"}` })
    if (!session.url) return { error: "Checkout could not be started. Please try again." }
    let update = admin.from("payments").update({ stripe_session_id: session.id }).eq("id", payment.id)
    update = previousSessionId ? update.eq("stripe_session_id", previousSessionId) : update.is("stripe_session_id", null)
    const saved = await update.select("stripe_session_id").maybeSingle()
    if (saved.error) return { error: "We couldn't complete checkout setup. Please contact our team." }
    if (!saved.data) {
      const current = await admin.from("payments").select("stripe_session_id").eq("id", payment.id).single()
      if (current.data?.stripe_session_id !== session.id) return { error: "Checkout is being prepared. Please try again." }
    }
    await admin.from("armed_guard_enrollments").update({ status: "checkout_started" }).eq("id", enrollment.id).eq("status", "pending")
    redirect(session.url)
  } catch (error) {
    // Next.js redirects are thrown as control-flow exceptions; do not swallow.
    if (error && typeof error === "object" && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error
    console.error("[armed-guard] checkout start failed", error instanceof Error ? error.name : "unknown")
    return { error: "Checkout is temporarily unavailable. Please try again or contact our team." }
  }
}
