"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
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
import { matchAccessCode, type MatchedAccessCode } from "@/lib/access-codes"
import { rateLimit } from "@/lib/rate-limit"
import { provisionDirectGuard } from "@/lib/armed-guard/direct-enrollment"
import { autoAssignConciergeAgent } from "@/lib/concierge/assign"

const selection = z.object({
  fullName: z.string().trim().min(2).max(160),
  password: z.string().min(8).max(128),
})

export type GuardSetupState = { error?: string }
export type GuardDiscountPreview = { ok?: true; priceCents?: number; label?: string; error?: string }

function validGuardDiscount(discount: MatchedAccessCode | null): discount is MatchedAccessCode & { priceCents: number; maxUses: number } {
  return !!discount && discount.kind === "discount" && discount.packageKey === ARMED_GUARD_PACKAGE_KEY &&
    typeof discount.priceCents === "number" && (discount.priceCents === 0 ? discount.maxUses === 1 : discount.priceCents >= 50) &&
    discount.priceCents < ARMED_GUARD_PRICE_CENTS && !!discount.maxUses
}

export async function previewGuardDiscount(_prev: GuardDiscountPreview, form: FormData): Promise<GuardDiscountPreview> {
  void _prev
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  if (!await rateLimit(`guard-discount:${auth.userId}`, 8)) return { error: "Too many code attempts. Please wait a minute and try again." }
  const db = await createClient()
  const { data: enrollment, error: enrollmentError } = await db.from("armed_guard_enrollments")
    .select("case_id, client_id, status, discount_code_fingerprint")
    .eq("profile_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (enrollmentError || !enrollment || !["pending", "checkout_started"].includes(enrollment.status)) {
    return { error: "Your guard enrollment is not ready yet." }
  }
  const discount = matchAccessCode(String(form.get("discountCode") ?? ""), ARMED_GUARD_PACKAGE_KEY)
  if (!validGuardDiscount(discount)) return { error: "That discount code isn't valid for this service." }
  if (enrollment.status === "checkout_started" && enrollment.discount_code_fingerprint !== discount.fingerprint) {
    return { error: "Your checkout price is already reserved. Please continue or contact our team." }
  }
  // Claims are staff-only; this read-only service-role query checks availability
  // for the authenticated caller's case. Checkout still claims atomically.
  const admin = createAdminClient()
  const [allClaims, ownClaim] = await Promise.all([
    admin.from("promo_code_claims").select("case_id", { count: "exact", head: true }).eq("code_fingerprint", discount.fingerprint),
    admin.from("promo_code_claims").select("case_id").eq("code_fingerprint", discount.fingerprint)
      .eq("case_id", enrollment.case_id).eq("client_id", enrollment.client_id).maybeSingle(),
  ])
  if (allClaims.error || ownClaim.error || allClaims.count === null) return { error: "We couldn't check that code. Please try again." }
  if (!ownClaim.data && allClaims.count >= discount.maxUses) return { error: "This code has already been used." }
  return { ok: true, priceCents: discount.priceCents, label: discount.label }
}

// A previously opened, undiscounted Stripe checkout must be expired before a
// new discount can be applied. Never alter paid or processing checkouts.
export async function restartGuardCheckout(): Promise<{ ok?: true; error?: string }> {
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  if (!await rateLimit(`guard-restart:${auth.userId}`, 8)) return { error: "Please wait a minute and try again." }
  const db = await createClient()
  const { data: enrollment } = await db.from("armed_guard_enrollments")
    .select("payment_id, case_id, client_id, status, discount_code_fingerprint")
    .eq("profile_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (!enrollment?.payment_id || enrollment.status !== "checkout_started" || enrollment.discount_code_fingerprint) {
    return { error: "This checkout needs a team review before it can be changed." }
  }
  // The authenticated user's enrollment supplies the payment ID; staff-only
  // payment records are accessed with the service role for Stripe reconciliation.
  const admin = createAdminClient()
  const { data: payment } = await admin.from("payments")
    .select("id, case_id, client_id, status, amount_cents, currency, brand, package_key, stripe_session_id")
    .eq("id", enrollment.payment_id).maybeSingle()
  if (!payment || payment.case_id !== enrollment.case_id || payment.client_id !== enrollment.client_id ||
      payment.status !== "pending" || payment.amount_cents !== ARMED_GUARD_PRICE_CENTS ||
      payment.currency !== "usd" || payment.brand !== "gln" || payment.package_key !== ARMED_GUARD_PACKAGE_KEY ||
      !payment.stripe_session_id) return { error: "This checkout needs a team review before it can be changed." }
  const stripe = getStripe()
  if (!stripe) return { error: "Checkout is temporarily unavailable. Please contact our team." }
  try {
    let session = await stripe.checkout.sessions.retrieve(payment.stripe_session_id)
    if (session.status === "open" && session.payment_status === "unpaid") session = await stripe.checkout.sessions.expire(session.id)
    if (session.status !== "expired" || session.payment_status !== "unpaid") {
      return { error: "Your payment may be processing. Please contact our team before trying again." }
    }
    const result = await admin.rpc("reset_undiscounted_guard_checkout", {
      p_payment_id: payment.id, p_profile_id: auth.userId, p_expected_session_id: session.id,
    })
    if (result.error || !result.data) return { error: "Checkout changed while we were updating it. Please refresh or contact our team." }
    revalidatePath("/portal/armed-guard")
    return { ok: true }
  } catch (error) {
    console.error("[armed-guard] checkout restart failed", error instanceof Error ? error.name : "unknown")
    return { error: "We couldn't restart checkout safely. Please contact our team." }
  }
}

export async function resumeDirectGuardEnrollment(_prev: GuardSetupState): Promise<GuardSetupState> {
  void _prev
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln" || !auth.email) return { error: "Please sign in on Gun License NYC." }
  try {
    await provisionDirectGuard(auth.userId, auth.email)
  } catch {
    return { error: "We couldn't prepare your enrollment. Please contact our team for help." }
  }
  redirect("/portal/armed-guard")
}

export async function prepareGuardEnrollment(_prev: GuardSetupState, form: FormData): Promise<GuardSetupState> {
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  const values = selection.safeParse(Object.fromEntries(form))
  if (!values.success) return { error: "Enter your name and a password of at least 8 characters." }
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
  // A recent email OTP proves the caller controls this address before a
  // password is set or an existing lead can be linked to their account.
  const passwordResult = await supabase.auth.updateUser({ password: values.data.password })
  if (passwordResult.error) return { error: "We couldn't set your password. Please request a new secure email link and try again." }
  try {
    await ensureClientCaseForProfile(admin, {
      profileId: auth.userId, email, fullName: values.data.fullName, brand: "gln", exactLeadEmail: true,
    })
  } catch {
    return { error: "We couldn't set up your account. Please contact our team." }
  }
  const kase = await getMyCase()
  if (!kase || kase.brand !== "gln") return { error: "We couldn't locate your Gun License NYC case." }
  const { error } = await admin.rpc("create_guard_enrollment", {
    p_profile_id: auth.userId, p_case_id: kase.id, p_employer_name: null,
    p_residence: null, p_employer_support: "unsure",
    p_guard_registration: "unsure", p_pistol_license: "unsure",
  })
  if (error) return { error: "Your existing application needs a team review before guard enrollment. Please contact us." }
  redirect("/portal/armed-guard")
}

export async function startGuardCheckout(_prev: GuardSetupState, form: FormData): Promise<GuardSetupState> {
  void _prev
  const auth = await requireRole(["client"])
  if (await getRequestBrandKey() !== "gln") return { error: "Please continue on Gun License NYC." }
  const rawCode = String(form.get("discountCode") ?? "").trim()
  if (rawCode && !await rateLimit(`guard-discount:${auth.userId}`, 8)) {
    return { error: "Too many code attempts. Please wait a minute and try again." }
  }
  const discount = rawCode ? matchAccessCode(rawCode, ARMED_GUARD_PACKAGE_KEY) : null
  if (rawCode && !validGuardDiscount(discount)) {
    return { error: "That discount code isn't valid for this service." }
  }
  if (process.env.ARMED_GUARD_TEST_ONLY === "true" && !discount) {
    return { error: "This test checkout requires the test code." }
  }
  const supabase = await createClient()
  const { data: enrollment } = await supabase.from("armed_guard_enrollments")
    .select("id, case_id, client_id, payment_id, status").eq("profile_id", auth.userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (!enrollment?.payment_id) return { error: "Your guard enrollment is not ready yet." }
  if (enrollment.status === "review") return { error: "Your payment needs a team review. Please contact us." }
  const admin = createAdminClient()
  // The case and payment come from the caller's RLS-visible enrollment, never
  // browser inputs. Payment rows are staff-write-only; the service role is
  // needed to link the Stripe session created for this verified caller.
  const { data: payment } = await admin.from("payments")
    .select("id, case_id, client_id, amount_cents, currency, package_key, brand, status, stripe_session_id, updated_at")
    .eq("id", enrollment.payment_id).maybeSingle()
  if (!payment || payment.case_id !== enrollment.case_id || payment.client_id !== enrollment.client_id ||
      (payment.amount_cents !== 0 && payment.amount_cents < 50) || payment.amount_cents > ARMED_GUARD_PRICE_CENTS || payment.currency.toLowerCase() !== "usd" ||
      payment.package_key !== ARMED_GUARD_PACKAGE_KEY || payment.brand !== "gln") {
    return { error: "Your payment needs a team review. Please contact us." }
  }
  if (payment.status === "paid" || enrollment.status === "paid") redirect("/portal/armed-guard?checkout=return")
  if (payment.status !== "pending") return { error: "This payment needs review before another attempt. Please contact our team." }
  if (discount?.priceCents === 0) {
    // Service-role-only transaction rechecks ownership, prevents replacement of
    // an existing Stripe session, claims the code once, and records a waiver.
    const result = await admin.rpc("redeem_guard_full_discount", {
      p_payment_id: payment.id, p_profile_id: auth.userId,
      p_fingerprint: discount.fingerprint, p_label: discount.label,
    })
    if (result.error || !result.data) return { error: "That checkout or discount code isn't available. Please contact our team." }
    try { await autoAssignConciergeAgent(admin, enrollment.case_id) }
    catch (error) { console.error("[armed-guard] waived enrollment assignment failed", error instanceof Error ? error.name : "unknown") }
    revalidatePath("/portal", "layout")
    redirect("/portal/armed-guard?checkout=return")
  }
  const stripe = getStripe()
  if (!stripe) return { error: "Online payment is temporarily unavailable. Please contact our team." }
  try {
    // Serialize price selection and one-time claims before a Stripe session can
    // be created. Once reserved, the amount cannot change on a racing request.
    const reserved = await admin.rpc("reserve_guard_checkout", {
      p_payment_id: payment.id, p_profile_id: auth.userId,
      p_fingerprint: discount?.fingerprint ?? null, p_label: discount?.label ?? null,
      p_price_cents: discount?.priceCents ?? null, p_max_uses: discount?.maxUses ?? null,
    })
    if (reserved.error || reserved.data == null) {
      return { error: "That checkout or discount code isn't available. Please contact our team." }
    }
    if (discount?.flavor === "demo") {
      // The QA code is explicitly test-only. Exclude its case from ordinary
      // client queues and reporting before creating a real, low-value payment.
      const marked = await admin.from("cases").update({ is_demo: true }).eq("id", enrollment.case_id).select("id").maybeSingle()
      if (marked.error || !marked.data) return { error: "We couldn't prepare the test case. Please contact our team." }
    }
    const checkoutAmount = reserved.data
    const previousSessionId = payment.stripe_session_id
    if (previousSessionId) {
      const existing = await stripe.checkout.sessions.retrieve(previousSessionId)
      if (existing.status === "open" && existing.url) redirect(existing.url)
      if (existing.status !== "expired") return { error: "Your payment is processing. Please check back shortly or contact our team." }
    }
    const metadata = { payment_id: payment.id, case_id: enrollment.case_id, client_id: enrollment.client_id, package_key: ARMED_GUARD_PACKAGE_KEY, brand: "gln" }
    const session = await stripe.checkout.sessions.create({
      mode: "payment", integration_identifier: "hosted_web_0002", customer_email: auth.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: checkoutAmount,
        product_data: { name: "Gun License NYC — Armed Guard application preparation", description: "Service fee. Government and training fees are separate." } } }],
      success_url: brandUrl("gln", "/portal/armed-guard?checkout=return"),
      cancel_url: brandUrl("gln", "/portal/armed-guard?checkout=canceled"),
      metadata, payment_intent_data: { metadata },
    }, { idempotencyKey: `armed_guard_${payment.id}_${previousSessionId ?? payment.updated_at}` })
    if (!session.url) return { error: "Checkout could not be started. Please try again." }
    let update = admin.from("payments").update({ stripe_session_id: session.id }).eq("id", payment.id)
    update = previousSessionId ? update.eq("stripe_session_id", previousSessionId) : update.is("stripe_session_id", null)
    const saved = await update.select("stripe_session_id").maybeSingle()
    if (saved.error) return { error: "We couldn't complete checkout setup. Please contact our team." }
    if (!saved.data) {
      const current = await admin.from("payments").select("stripe_session_id").eq("id", payment.id).single()
      if (current.data?.stripe_session_id !== session.id) return { error: "Checkout is being prepared. Please try again." }
    }
    redirect(session.url)
  } catch (error) {
    // Next.js redirects are thrown as control-flow exceptions; do not swallow.
    if (error && typeof error === "object" && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error
    console.error("[armed-guard] checkout start failed", error instanceof Error ? error.name : "unknown")
    return { error: "Checkout is temporarily unavailable. Please try again or contact our team." }
  }
}
