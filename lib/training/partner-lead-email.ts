import "server-only"

import { brand } from "@/config/brand"
import { yadClientClassLabel, YAD_LIVE, YAD_NAME } from "@/content/training/yad"
import { sendEmail } from "@/lib/email"
import { renderEmail } from "@/lib/email/template"
import { describePartnerLead, partnerLeadValues, type PartnerLeadInput } from "./partner-lead"

const clean = (value: string) => value.replace(/[\r\n]+/g, " ")

/**
 * Tell the team, and (once live) the client. Email is best effort: the request
 * is already saved, so a failure here is reported in the logs and never lost.
 */
export async function sendPartnerLeadEmails(input: PartnerLeadInput, options: { repeat: boolean }): Promise<void> {
  const about = describePartnerLead(partnerLeadValues(input))
  const dial = input.mobile.replace(/[^\d+]/g, "")
  const team = renderEmail({
    brand: "gln",
    eyebrow: YAD_LIVE ? "YAD request" : "Test YAD request",
    heading: `${input.name}: ${about.className}`,
    paragraphs: [
      ...(options.repeat ? ["This updates a request they sent in the last 24 hours."] : []),
      `Class: ${about.className}. Group: ${about.group}. Price shown: ${about.price}.`,
      `Where: ${about.location}.${about.address ? ` Address: ${about.address}.` : ""}`,
      `Mobile: ${input.mobile}`,
      `Email: ${input.email}`,
      "They agreed to share these details with YAD. Introduce them from Admin, Training. Reply to this email to write to the client.",
    ],
    cta: { label: `Call ${clean(input.name)}`, url: `tel:${dial}` },
    footnote: `Staff list: ${brand.url}/admin/training`,
  })
  const jobs = [
    sendEmail({
      brand: "gln",
      to: brand.contact.email,
      replyTo: input.email,
      subject: clean(
        `${YAD_LIVE ? "" : "[TEST] "}YAD request${options.repeat ? " updated" : ""}: ${about.className}, ${about.group}, ${about.location}, ${input.name}`
      ),
      html: team.html,
      text: team.text,
    }),
  ]
  // Clients hear from us only once the page is public.
  if (YAD_LIVE && !options.repeat) {
    const unsure = input.need === "unsure"
    const client = renderEmail({
      brand: "gln",
      eyebrow: "Your training request",
      heading: `We’ll introduce you to ${YAD_NAME}`,
      paragraphs: [
        `Hi ${input.name.split(/\s+/)[0]}, we have your request. We’ll introduce you to YAD by email, and you’ll pick a date together.`,
        unsure
          ? "You weren’t sure which class you need, so we’ll call you first."
          : `Your class: ${yadClientClassLabel(input.place, input.need)}. YAD’s price: ${about.price}.`,
        `Where: ${about.address ?? about.location}.`,
        "You book with YAD and pay YAD directly. You haven’t been charged, and there’s nothing to pay us for the class.",
      ],
      recipientReason: "You received this because you asked to be introduced to YAD Tactical Academy.",
    })
    jobs.push(
      sendEmail({ brand: "gln", to: input.email, subject: "Your YAD training request", html: client.html, text: client.text })
    )
  }
  const results = await Promise.allSettled(jobs)
  if (results.some((result) => result.status === "rejected" || "error" in result.value)) {
    console.error("[yad] a request was saved but an email was not sent")
  }
}
