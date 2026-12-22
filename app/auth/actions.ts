"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { cookies, headers } from "next/headers"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { ensureClientCaseForProfile } from "@/lib/onboarding"
import { brandUrl } from "@/lib/brand/origin"
import { getRequestBrandKey } from "@/lib/brand/server"
import { BRANDS } from "@/config/brands"
import { rateLimit, clientIpFrom } from "@/lib/rate-limit"
import { honeypotTripped } from "@/lib/honeypot"
import { invitationPath, invitationSuffix } from "@/lib/invitation"
import { safeInternalPath } from "@/lib/safe-redirect"
import { EMAIL_ENABLED, sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"

/** Best-effort caller IP for throttling unauthenticated auth attempts. */
async function callerIp(): Promise<string> {
  return clientIpFrom(await headers())
}

export interface AuthFormState {
  error?: string
}

export interface ResetRequestState {
  error?: string
  sent?: boolean
}

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
})

const signUpSchema = z.object({
  fullName: z.string().min(2, "Enter your full name"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"),
})

export async function login(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  // SEC-22 — throttle credential-stuffing / brute force per IP and per email.
  const ip = await callerIp()
  if (!await rateLimit(`login:ip:${ip}`, 10) || !await rateLimit(`login:email:${parsed.data.email.toLowerCase()}`, 8)) {
    return { error: "Too many attempts. Please wait a minute and try again." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  // SEC-12 — never surface the raw provider error (it distinguishes "no such
  // user" from "wrong password", enabling account enumeration).
  if (error) return { error: "That email or password is incorrect." }

  // SEC-17 — only ever redirect to a same-site path.
  redirect(safeInternalPath(formData.get("redirect")))
}

export async function signUp(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  // SEC-06 — honeypot: a hidden field no human fills. Bots do.
  // Return the neutral success path so the bot learns nothing.
  if (honeypotTripped(formData)) {
    redirect("/auth/login")
  }

  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  // SEC-06 — throttle automated account creation per IP.
  const ip = await callerIp()
  if (!await rateLimit(`signup:ip:${ip}`, 5)) {
    return { error: "Too many sign-ups from this network. Please wait a minute and try again." }
  }

  const requestBrandKey = await getRequestBrandKey()
  const supabase = await createClient()
  // Role is NOT set here: user_metadata (options.data) is client-controlled, and
  // handle_new_user deliberately ignores it for role — self-serve signups always
  // become 'client'. Non-client roles are set via app_metadata in the
  // service-role creation flows only.
  const invited = requestBrandKey === "gln" && formData.get("redirect") === invitationPath
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      // Only used if email confirmation is ever re-enabled at the project level;
      // with "Confirm email" OFF (see docs/AUTH_EMAIL_CONFIRMATION.md), signUp
      // returns a session directly and this round-trip never happens.
      emailRedirectTo: brandUrl(requestBrandKey, "/auth/callback?next=" + (invited ? encodeURIComponent(invitationPath) : "/dashboard")),
    },
  })
  // SEC-12 — don't echo the raw provider error. Neutral wording also avoids
  // confirming whether an email is already registered.
  if (error) return { error: "We couldn't create your account. If you already have one, try signing in." }

  // Open their case immediately so they land in a ready portal — no manual
  // handoff. Non-fatal if it fails: the portal falls back to the "concierge
  // will reach out" state and staff can open the case.
  if (data.user) {
    try {
      const admin = createAdminClient()
      await ensureClientCaseForProfile(admin, {
        profileId: data.user.id,
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        brand: requestBrandKey,
      })
    } catch (e) {
      console.error("signup auto-provision failed", e)
    }
  }

  // Confirm-email OFF → signUp returns a live session; drop them straight into
  // intake (not the generic dashboard). Intake is what personalizes the whole
  // checklist, so the fastest first hour starts there — and the portal soft-gate
  // keeps a brand-new applicant from wandering a half-empty portal before it's
  // done. If confirmation is ever turned back on, there's no session yet, so
  // send them to sign in (they'll confirm via the email link first).
  // The first thing a new applicant sees is the licence-category decision.
  // Service level comes next, after the system knows which checklist is truthful.
  if (data.session) redirect(invited ? invitationPath : "/portal/license-path?new=1")
  redirect("/auth/login"+(invited ? invitationSuffix(invitationPath) : ""))
}

/**
 * Truly end the session. supabase.auth.signOut() emits cookie-removal writes
 * through the SSR adapter, but that adapter's setAll swallows errors and does
 * NOT sweep the chunked auth cookies (sb-<ref>-auth-token.0/.1). A surviving
 * chunk lets proxy.ts still see a user and — per its intentional "signed-in →
 * /dashboard" bounce — auto-log you back in. So we delete every sb-* cookie
 * explicitly, then revalidate the layout so the deletions flush before the
 * redirect throws.
 */
async function clearSession() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const jar = await cookies()
  for (const c of jar.getAll()) {
    if (c.name.startsWith("sb-")) jar.delete(c.name)
  }
  revalidatePath("/", "layout")
}

export async function signOut() {
  await clearSession()
  redirect("/auth/login?loggedout=1")
}

/**
 * "Use a different account": sign out cleanly, then land on the login form.
 * Unlike a bare link to /auth/login (which the proxy bounces back to the
 * dashboard for a signed-in user), this signs out first so the form is reached.
 */
export async function switchAccount() {
  await clearSession()
  redirect("/auth/login?switch=1")
}

const emailSchema = z.object({ email: z.string().email("Enter a valid email") })

/**
 * Send a password-reset email. Neutral by design: the response is identical
 * whether or not an account exists, so it never leaks which emails are
 * registered. The recovery link lands on /auth/callback (type=recovery), which
 * establishes the recovery session and forwards to /auth/reset-password.
 */
export async function requestPasswordReset(
  _prev: ResetRequestState,
  formData: FormData
): Promise<ResetRequestState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a valid email" }
  }
  const requestBrandKey = await getRequestBrandKey()
  const requestBrand = BRANDS[requestBrandKey]
  const supabase = await createClient()
  const email = parsed.data.email
  const redirectTo = brandUrl(requestBrandKey, "/auth/callback?next=/auth/reset-password")

  // Prefer a from-us BRANDED email: a stock, Supabase-signed reset reads like
  // phishing for a gun-licensing account. We mint the recovery link with the
  // service role so Supabase does NOT auto-send, then send it through our own
  // template. If Resend isn't configured yet (EMAIL_ENABLED false), or the link
  // can't be minted, we fall back to Supabase's native send so reset never
  // breaks — this upgrades to the branded mail automatically once Resend is live.
  if (EMAIL_ENABLED) {
    try {
      // Service role required to generate an action link without auto-sending.
      const admin = createAdminClient()
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      })
      const actionLink = data?.properties?.action_link
      if (!error && actionLink) {
        const { html, text } = renderEmail({
          brand: requestBrandKey,
          preheader: `Reset your ${requestBrand.name} password — this link expires in 60 minutes.`,
          eyebrow: "Account security",
          heading: "Reset your password",
          paragraphs: [
            `We received a request to reset the password for your ${requestBrand.name} account. Choose a new password with the button below.`,
          ],
          cta: { label: "Choose a new password", url: actionLink },
          footnote:
            `This link expires in 60 minutes. If you didn't request a reset, you can ignore this email — ` +
            `your password won't change. Questions? Contact ${requestBrand.supportEmail}.`,
        })
        const res = await sendEmail({
          brand: requestBrandKey,
          to: email,
          subject: `Reset your ${requestBrand.name} password`,
          html,
          text,
        })
        // Delivered (or console-logged in a non-Resend env) → done. Only a hard
        // send error drops us to the Supabase fallback below.
        if (!("error" in res)) return { sent: true }
      }
    } catch {
      // Any failure (unknown account, link error, transient) → neutral fallback.
    }
  }

  // Fallback: Supabase generates + sends its own recovery email. Kept as the
  // default until Resend is verified. Ignore the result: surfacing an error
  // here would reveal account existence.
  if (requestBrandKey === "fl") {
    console.warn("[auth.reset_fallback_native] brand=fl")
  }
  await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  return { sent: true }
}

const updatePasswordSchema = z.object({
  password: z.string().min(8, "Use at least 8 characters"),
})

/**
 * Set a new password. Requires the recovery session the callback established;
 * if it's missing/expired, updateUser errors and we route the user to request
 * a fresh link rather than showing a raw Supabase error.
 */
export async function updatePassword(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "")
  const confirm = String(formData.get("confirm") ?? "")
  const parsed = updatePasswordSchema.safeParse({ password })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid password" }
  }
  if (password !== confirm) {
    return { error: "Passwords don't match" }
  }
  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    return { error: "This reset link has expired or is invalid. Request a new one below." }
  }
  redirect("/dashboard")
}
