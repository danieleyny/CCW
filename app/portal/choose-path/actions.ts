"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { requireRole } from "@/lib/auth"
import { getMyCase } from "@/lib/portal"
import { createAdminClient } from "@/lib/supabase/admin"
import { logActivity } from "@/lib/activity"
import { rateLimit, clientIpFrom } from "@/lib/rate-limit"
import { hasPaidPackage } from "@/lib/packages"
import { autoAssignConciergeAgent } from "@/lib/concierge/assign"
import { matchAccessCode } from "@/lib/access-codes"
import { startCheckout, type EnrollResult } from "@/app/portal/enroll/actions"
import { BRANDS, type BrandKey } from "@/config/brands"

const schema = z.object({
  packageKey: z.enum(["self_guided", "full_concierge"]),
  mode: z.enum(["full", "deposit"]),
})

/**
 * CONCIERGE Phase 1 — the post-intake fork. Selecting a path (1) records the
 * experience switch on the case, then (2) hands straight off to the existing
 * checkout so there's ONE payment machine and one price source (the DB package,
 * never hardcoded). Self-Guided and Full Concierge are the same purchase flow at
 * two prices; only `service_mode` diverges the experience afterward.
 *
 * The choice is reversible until paid — re-picking overwrites `service_mode`.
 */
export async function choosePath(_prev: EnrollResult, formData: FormData): Promise<EnrollResult> {
  await requireRole(["client"])
  const parsed = schema.safeParse({
    packageKey: formData.get("packageKey"),
    mode: formData.get("mode") ?? "full",
  })
  if (!parsed.success) return { error: "Please choose a path." }
  const { packageKey } = parsed.data

  const myCase = await getMyCase()
  if (!myCase) return { error: "Your case isn't set up yet." }
  if (!myCase.application_type) redirect("/portal/license-path")
  const caseBrand = myCase.brand as BrandKey
  if (!BRANDS[caseBrand].packages.includes(packageKey)) {
    return { error: "That path isn't available for this account." }
  }

  const serviceMode = packageKey === "full_concierge" ? "concierge" : "self_guided"

  // Service-role justified: `cases` is staff-managed (cases_update RLS is
  // is_staff_or_admin only). This is a client-initiated write of a server-derived
  // experience switch to their OWN case, gated by requireRole + getMyCase
  // ownership above — the same convention startCheckout uses for payments.
  const admin = createAdminClient()
  await admin.from("cases").update({ service_mode: serviceMode }).eq("id", myCase.id)

  await logActivity({
    action: "case.path_selected",
    caseId: myCase.id,
    clientId: myCase.client_id,
    entity: "case",
    entityId: myCase.id,
    detail: { service_mode: serviceMode, package: packageKey },
  })

  // Self-Guided: straight to intake, low-friction — they pay when ready (the
  // portal's soft enroll nudge). Full Concierge: pay first ($1,000), then the
  // paid dashboard opens — and they NEVER see intake (we fill it out for them).
  if (serviceMode === "self_guided") {
    redirect("/portal/intake")
  }

  // Concierge → the existing checkout (Stripe → Checkout redirect on success,
  // whose success_url routes a paid concierge case to /portal/concierge;
  // Stripe-off / custom price → recorded invoice-request fallback).
  return startCheckout(_prev, formData)
}

// ── ACCESS CODES · comp-code redemption and fixed-price checkout ─────────────
const redeemSchema = z.object({
  packageKey: z.enum(["self_guided", "full_concierge"]),
  code: z.string().min(1).max(64),
})

export type RedeemResult = { error?: string; ok?: boolean; requested?: boolean }

/**
 * Redeem a comp or fixed-price access code. Comp codes write a paid $0 row;
 * discount codes enter the normal checkout with a server-derived price. Security
 * lives here: the codes never reach the browser, matching is timing-safe, every
 * attempt is rate-limited and failure is one generic message.
 */
export async function redeemAccessCode(_prev: RedeemResult, formData: FormData): Promise<RedeemResult> {
  await requireRole(["client"])

  const myCase = await getMyCase()
  if (!myCase) return { error: "Your case isn't set up yet." }
  if (!myCase.application_type) redirect("/portal/license-path")

  // Rate limit FIRST, on both IP and case — IP alone rotates, case alone multiplies.
  const ip = clientIpFrom(await headers())
  if (!await rateLimit(`access-code:${ip}`, 5, 10 * 60_000)) {
    return { error: "Too many attempts. Try again shortly." }
  }
  if (!await rateLimit(`access-code-case:${myCase.id}`, 5, 10 * 60_000)) {
    return { error: "Too many attempts. Try again shortly." }
  }

  const parsed = redeemSchema.safeParse({
    packageKey: formData.get("packageKey"),
    code: formData.get("code"),
  })
  if (!parsed.success) return { error: "That code isn't valid." }
  const { packageKey, code } = parsed.data
  const caseBrand = myCase.brand as BrandKey
  if (!BRANDS[caseBrand].packages.includes(packageKey)) {
    return { error: "That code is for a different service." }
  }

  const matched = matchAccessCode(code, packageKey)
  if (!matched) {
    // Log the failure — with the input length only, never the raw attempt.
    await logActivity({
      action: "access_code.rejected",
      caseId: myCase.id,
      clientId: myCase.client_id,
      entity: "case",
      entityId: myCase.id,
      detail: { package: packageKey, ip },
    })
    return { error: "That code isn't valid." }
  }

  const admin = createAdminClient()

  // One redemption per case — if already unlocked, don't write a second row.
  if (await hasPaidPackage(admin, myCase.id, packageKey)) {
    return { error: "You already have access." }
  }

  const serviceMode = packageKey === "full_concierge" ? "concierge" : "self_guided"

  if (matched.kind === "discount") {
    // Service-role justified: the client may change only their own case to the
    // server-derived mode associated with the selected package. Payment remains
    // pending until the signed Stripe webhook confirms it.
    await admin.from("cases").update({ service_mode: serviceMode }).eq("id", myCase.id)
    await logActivity({
      action: "access_code.checkout_started",
      caseId: myCase.id,
      clientId: myCase.client_id,
      entity: "case",
      entityId: myCase.id,
      detail: { code_label: matched.label, package: packageKey, price_cents: matched.priceCents, ip },
    })

    // startCheckout validates the code again and is the single writer for the
    // pending payment and Stripe Checkout Session.
    return startCheckout(_prev, formData)
  }

  // Bounded complimentary codes use the existing database claim lock, so a
  // single-use waiver cannot be redeemed by two different cases. A retry for
  // the same case is allowed if writing the payment row failed previously.
  if (matched.maxUses) {
    const { data: claim, error: claimError } = await admin.rpc("claim_promo_code", {
      p_code_fingerprint: matched.fingerprint,
      p_code_label: matched.label,
      p_case_id: myCase.id,
      p_client_id: myCase.client_id,
      p_max_uses: matched.maxUses,
    })
    if (claimError || !claim) return { error: "Couldn't apply that code. Try again." }
    if (claim === "exhausted") return { error: "This code has already been used." }
    if (claim !== "claimed" && claim !== "existing") return { error: "Couldn't apply that code. Try again." }
  }

  // The paid $0 row — same shape as recordOfflinePayment. $0 + the explicit
  // description means a comp can never be mistaken for revenue.
  const { error: payErr } = await admin.from("payments").insert({
    case_id: myCase.id,
    client_id: myCase.client_id,
    amount_cents: 0,
    type: "full",
    status: "paid",
    paid_at: new Date().toISOString(),
    package_key: packageKey,
    brand: caseBrand,
    description: `Access code redeemed (${matched.label}) — comped, no payment collected`,
  })
  if (payErr) return { error: "Couldn't apply that code. Try again." }

  await admin
    .from("cases")
    .update({ service_mode: serviceMode, ...(matched.flavor === "demo" ? { is_demo: true } : {}) })
    .eq("id", myCase.id)

  if (packageKey === "full_concierge") {
    await autoAssignConciergeAgent(admin, myCase.id)
  }

  await logActivity({
    action: "access_code.redeemed",
    caseId: myCase.id,
    clientId: myCase.client_id,
    entity: "case",
    entityId: myCase.id,
    detail: { code_label: matched.label, package: packageKey, flavor: matched.flavor, ip },
  })

  // Land exactly where a paying customer lands.
  redirect(serviceMode === "concierge" ? "/portal/concierge" : "/portal/intake")
}
