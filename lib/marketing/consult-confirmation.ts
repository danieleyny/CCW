import { BRANDS, type BrandKey } from "@/config/brands"
import { CALL_HOURS } from "@/config/call-hours"
import { generateIcs } from "@/lib/calendar/ics"
import { clock, dayName } from "@/lib/consult-slots"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"

/** Confirms a call with the person who booked it, with an invite for their calendar. */
export async function sendConsultConfirmation(input: { brand: BrandKey; id: string; name: string; email: string; phone: string; local: string; at: Date }) {
  const brand = BRANDS[input.brand]
  const [day, time] = input.local.split("T")
  const when = `${dayName(day)} at ${clock(time.slice(0, 5))}, New York time`
  const { html, text } = renderEmail({
    brand: input.brand,
    eyebrow: "Your call",
    heading: `We’ll call you ${dayName(day, { weekday: "long" })} at ${clock(time.slice(0, 5))}.`,
    paragraphs: [
      `Hi ${input.name.trim().split(/\s+/)[0]}, your free ${CALL_HOURS.length}-minute call is set for ${when}. We’ll call ${input.phone}.`,
      "It helps to have your questions handy. There is nothing to prepare and nothing to pay.",
      "Need to change it? Reply to this email and we’ll find another time.",
    ],
    recipientReason: `You’re getting this because you booked a call with ${brand.name}.`,
  })
  const sent = await sendEmail({
    brand: input.brand,
    to: input.email,
    subject: `Your call with ${brand.name}: ${dayName(day, { weekday: "short", month: "short", day: "numeric" })}, ${clock(time.slice(0, 5))}`,
    html,
    text,
    attachments: [
      {
        filename: "call.ics",
        contentType: "text/calendar",
        content: generateIcs({
          uid: `consult-${input.id}@gunlicensenyc.com`,
          start: input.at,
          end: new Date(input.at.getTime() + CALL_HOURS.length * 60_000),
          summary: `Call with ${brand.name}`,
          description: `We’ll call you at ${input.phone}.`,
          location: "Phone",
          organizerName: brand.name,
          organizerEmail: brand.supportEmail,
          attendeeEmail: input.email,
        }),
      },
    ],
  })
  return !sent.skipped && !("error" in sent && sent.error)
}
