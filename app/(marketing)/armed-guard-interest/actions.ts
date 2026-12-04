"use server"

import { z } from "zod"
import { captureLead, type LeadState } from "@/app/(marketing)/actions"
import { HONEYPOT_FIELD } from "@/lib/honeypot"
import { getRequestBrandKey } from "@/lib/brand/server"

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

export async function submitGuardInterest(_previous: LeadState, input: FormData): Promise<LeadState> {
  if ((await getRequestBrandKey()) !== "gln") return { error: "This form is unavailable on this site." }
  const parsed = interestSchema.safeParse(Object.fromEntries(input))
  if (!parsed.success) return { error: "Please complete each field and enter a valid email address." }
  const v = parsed.data
  const lead = new FormData()
  lead.set("name", v.name)
  lead.set("email", v.email)
  lead.set("phone", v.phone)
  lead.set("source", "armed_guard_interest")
  lead.set("track", v.residence === "nyc" ? "resident" : "non_resident")
  lead.set(HONEYPOT_FIELD, String(input.get(HONEYPOT_FIELD) ?? ""))
  lead.set("message", [
    "Armed guard interest — staff review needed before enrollment and payment.",
    `Residence: ${v.residence}`,
    `Employer: ${v.employer}`,
    `Employer support: ${v.employerSupport}`,
    `NY security guard registration: ${v.guardRegistration}`,
    `Pistol license: ${v.pistolLicense}`,
  ].join("\n"))
  return captureLead({}, lead)
}
