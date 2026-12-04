import "server-only"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/admin"
import { brandUrl } from "@/lib/brand/origin"
import { EMAIL_ENABLED, sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"

/**
 * Send a one-time account-ownership link. The calling public action MUST apply
 * its own per-IP/email rate limit and honeypot before invoking this function.
 * This is not a payment or enrollment confirmation.
 */
export async function sendGuardSignIn(email: string): Promise<{ ok: true } | { ok: false }> {
  const parsed = z.string().trim().email().max(254).safeParse(email)
  if (!parsed.success || !EMAIL_ENABLED) return { ok: false }
  try {
    // Service role is needed to mint a Supabase magic link for our branded email;
    // no credentials, OTP or account data are returned to the browser.
    const admin = createAdminClient()
    const { data, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: parsed.data.toLowerCase(),
    })
    const token = data.properties?.hashed_token
    const type = data.properties?.verification_type
    // A newly created account can return a signup token; an existing account
    // returns a magiclink token. Never guess, or the first login fails.
    if (error || !token || (type !== "signup" && type !== "magiclink")) return { ok: false }
    const query = new URLSearchParams({ token_hash: token, type, next: "/portal/armed-guard" })
    const url = brandUrl("gln", `/auth/callback?${query.toString()}`)
    const message = renderEmail({
      brand: "gln",
      heading: "Continue your armed-guard request",
      paragraphs: [
        "Use this one-time link to verify your email and continue with Gun License NYC.",
        "If you did not request this link, you can ignore this message. No payment has been taken.",
      ],
      cta: { label: "Continue securely", url },
      recipientReason: "You received this because an armed-guard request was started with this email.",
    })
    const result = await sendEmail({
      brand: "gln", to: parsed.data.toLowerCase(),
      subject: "Continue your armed-guard request", ...message,
    })
    return result.skipped || result.error || !result.id ? { ok: false } : { ok: true }
  } catch (error) {
    // Do not log token, address, or the provider's raw response.
    console.error("[armed-guard] Could not send sign-in link", error instanceof Error ? error.name : "unknown")
    return { ok: false }
  }
}
