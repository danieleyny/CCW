"use server"

import { z } from "zod"
import { captureLead, type LeadState } from "@/app/(marketing)/actions"
import { HONEYPOT_FIELD } from "@/lib/honeypot"
import { getRequestBrandKey } from "@/lib/brand/server"
import { sendGuardSignIn } from "@/lib/armed-guard/email-signin"
import { honeypotTripped } from "@/lib/honeypot"
import { rateLimit } from "@/lib/rate-limit"
import { clientIpFrom } from "@/lib/rate-limit"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { provisionDirectGuard } from "@/lib/armed-guard/direct-enrollment"

export type GuardSignupState = { error?: string }

export async function createGuardAccount(_previous: GuardSignupState, input: FormData): Promise<GuardSignupState> {
  if ((await getRequestBrandKey()) !== "gln") return { error: "This form is unavailable on this site." }
  if (honeypotTripped(input)) return { error: "We couldn't create your account. Please try again." }
  const parsed = z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  }).safeParse(Object.fromEntries(input))
  if (!parsed.success) return { error: "Enter a valid email and a password of at least 8 characters." }
  if (parsed.data.password !== parsed.data.confirmPassword) return { error: "Your passwords don't match. Please try again." }
  const ip = clientIpFrom(await headers())
  if (!await rateLimit(`guard-signup:ip:${ip}`, 5)) return { error: "Too many sign-ups. Please wait a minute and try again." }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(), password: parsed.data.password,
    options: { data: { full_name: "Armed guard applicant" } },
  })
  if (error) return { error: "We couldn't create your account. If you already have one, please sign in or reset your password." }
  // Do not provision from an email address alone or from a fake/confirmation-only
  // signup response. Never adopt an existing lead without proof of ownership.
  if (!data.session || !data.user || data.session.user.id !== data.user.id || !data.user.email || !data.user.identities?.length) {
    return { error: "We couldn't complete account setup. Please contact our team for help." }
  }
  try {
    await provisionDirectGuard(data.user.id, data.user.email)
  } catch {
    // The account exists; the authenticated portal offers a safe retry.
    console.error("[armed-guard] account provisioning failed")
  }
  redirect("/portal/armed-guard")
}

export type GuardInterestState = LeadState & { signinSent?: boolean }

export async function resendGuardSignIn(_previous: GuardInterestState, input: FormData): Promise<GuardInterestState> {
  if ((await getRequestBrandKey()) !== "gln") return { error: "This form is unavailable on this site." }
  if (honeypotTripped(input)) return { ok: true }
  const email = z.string().trim().email().max(254).safeParse(input.get("email"))
  if (!email.success) return { error: "Enter a valid email address." }
  const normalized = email.data.toLowerCase()
  const ip = clientIpFrom(await headers())
  if (!await rateLimit(`guard-signin:ip:${ip}`, 5) || !await rateLimit(`guard-signin:email:${normalized}`, 3)) {
    return { error: "Too many requests. Please wait a minute and try again." }
  }
  const sent = await sendGuardSignIn(normalized)
  return sent.ok ? { ok: true, signinSent: true } : { error: "We couldn't send the link. Please contact our team." }
}

const interestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(40),
  residence: z.enum(["nyc", "ny_outside", "outside_ny"]),
  employer: z.string().trim().min(2).max(160),
  employerSupport: z.enum(["yes", "no", "unsure"]),
  guardRegistration: z.enum(["yes", "no", "unsure"]),
  pistolLicense: z.enum(["yes", "no", "unsure"]),
})

export async function submitGuardInterest(_previous: GuardInterestState, input: FormData): Promise<GuardInterestState> {
  if ((await getRequestBrandKey()) !== "gln") return { error: "This form is unavailable on this site." }
  if (honeypotTripped(input)) return { ok: true }
  const parsed = interestSchema.safeParse(Object.fromEntries(input))
  if (!parsed.success) return { error: "Please complete each field and enter a valid email address." }
  const v = parsed.data
  if (!await rateLimit(`guard-signin:email:${v.email.trim().toLowerCase()}`, 3)) {
    return { error: "Too many requests. Please wait a minute and try again." }
  }
  const lead = new FormData()
  lead.set("name", v.name)
  lead.set("email", v.email.trim().toLowerCase())
  lead.set("phone", v.phone)
  lead.set("source", "armed_guard_interest")
  lead.set("track", v.residence === "nyc" ? "resident" : "non_resident")
  lead.set("eligibility", JSON.stringify({ guard_interest: {
    employer: v.employer, residence: v.residence, employerSupport: v.employerSupport,
    guardRegistration: v.guardRegistration, pistolLicense: v.pistolLicense,
  } }))
  lead.set(HONEYPOT_FIELD, String(input.get(HONEYPOT_FIELD) ?? ""))
  lead.set("message", [
    "Armed guard interest — review employer sponsorship and case category.",
    `Residence: ${v.residence}`,
    `Employer: ${v.employer}`,
    `Employer support: ${v.employerSupport}`,
    `NY security guard registration: ${v.guardRegistration}`,
    `Pistol license: ${v.pistolLicense}`,
  ].join("\n"))
  const result = await captureLead({}, lead)
  if (!result.ok) return result
  const signIn = await sendGuardSignIn(v.email)
  return { ok: true, signinSent: signIn.ok }
}
