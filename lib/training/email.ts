import "server-only"

import { TRAINING_PAYMENT_COPY, REQUEST_RECEIVED } from "@/content/training/config"
import { renderEmail } from "@/lib/email/template"
import { sendEmail } from "@/lib/email"

import { brand } from "@/config/brand"
import type { TrainingSession } from "./types"
import { formatSessionTime, formatTrainingPrice } from "./format"

function sessionLine(sessions: TrainingSession[]) {
  return sessions.map((s) => {
    const date = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(`${s.date}T12:00:00Z`))
    return `${date} · ${formatSessionTime(s.start, s.end)}`
  }).join(", ")
}
export async function sendTrainingRequestEmails({registration: lead, course}: {
  registration: {first_name: string; last_name: string; email: string; mobile_phone: string; sms_opt_in: boolean; note: string | null}
  course: {title: string; sessions: TrainingSession[]; location_public: string; price_cents: number}
}) {
  const details = [course.title, sessionLine(course.sessions), course.location_public, formatTrainingPrice(course.price_cents) + ", paid directly to the training provider"]
  const team = renderEmail({
    brand: "gln", eyebrow: "Training", heading: "New seat request",
    paragraphs: [...details, lead.first_name + " " + lead.last_name, lead.email, lead.mobile_phone,
      "Text reminders " + (lead.sms_opt_in ? "requested" : "declined"), "Note — " + (lead.note || "None")],
    cta: {label: "Open training admin", url: brand.url + "/admin/training"},
  })
  const client = renderEmail({
    brand: "gln", eyebrow: "Training", heading: "Class request received",
    paragraphs: [REQUEST_RECEIVED, ...details, TRAINING_PAYMENT_COPY],
  })
  const results = await Promise.allSettled([
    sendEmail({brand: "gln", to: brand.contact.email, subject: "New training seat request", html: team.html, text: team.text}),
    sendEmail({brand: "gln", to: lead.email, subject: "Your training request", html: client.html, text: client.text}),
  ])
  results.forEach((r,i) => {
    if (r.status === "rejected" || "error" in r.value) console.error("[training] request email failed", i === 0 ? "staff" : "client")
  })
}

export async function sendTrainingConfirmedEmail(input: { email: string; name: string; title: string; locationPrivate: string | null }) {
  const email = renderEmail({
    brand: "gln",
    eyebrow: "Class details confirmed", heading: "Your NYS CCW class details are confirmed",
    paragraphs: [TRAINING_PAYMENT_COPY, `Hi ${input.name}, your registration for ${input.title} is confirmed.`, input.locationPrivate ? `Exact class address: ${input.locationPrivate}` : "The exact class address will be sent separately.", "Please bring a government-issued photo ID."],
  })
  return sendEmail({ brand: "gln", to: input.email, subject: "Your NYS CCW class details are confirmed", html: email.html, text: email.text })
}
