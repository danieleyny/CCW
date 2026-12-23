import { z } from "zod"
import {
  YAD_CLASS_LABEL,
  YAD_GROUPS,
  YAD_GROUP_LABEL,
  YAD_LIVES,
  YAD_LOCATION,
  YAD_LOCATIONS,
  YAD_NEEDS,
  YAD_PLACES,
  YAD_STATES,
  yadChoiceProblem,
  yadClassKey,
  yadPriceCents,
  yadPriceLabel,
  type YadClassKey,
  type YadGroup,
  type YadLocation,
} from "@/content/training/yad"

const line = (max: number) =>
  z.string().trim().max(max).refine((value) => !/[\r\n]/.test(value))

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "referrer",
] as const

/**
 * What the browser may send. It never sends a price or a class: the server works
 * both out from the answers. Unknown keys are dropped, so a forged price is
 * ignored rather than trusted.
 */
export const PARTNER_LEAD_SCHEMA = z
  .object({
    place: z.enum(YAD_PLACES),
    lives: z.enum(YAD_LIVES),
    need: z.enum(YAD_NEEDS),
    group: z.enum(YAD_GROUPS).nullable().default(null),
    location: z.enum(YAD_LOCATIONS),
    address: z
      .object({
        line1: line(160).pipe(z.string().min(4)),
        line2: line(80).default(""),
        city: line(80).pipe(z.string().min(2)),
        state: z.enum(YAD_STATES),
        zip: z.string().trim().regex(/^\d{5}$/),
      })
      .nullable()
      .default(null),
    name: line(120).pipe(z.string().min(2)),
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    mobile: line(40).refine((value) => {
      const digits = value.replace(/\D/g, "").length
      return digits >= 10 && digits <= 15
    }),
    consent: z.literal(true),
    utm: z.partialRecord(z.enum(UTM_KEYS), line(300)).default({}),
    /** Hidden field. People never see it; bots fill it in. */
    website: z.string().max(500).default(""),
  })
  .superRefine((value, ctx) => {
    const problem = yadChoiceProblem(value)
    if (problem) ctx.addIssue({ code: "custom", path: [problem], message: "These answers don't go together." })
    if (!YAD_LOCATION[value.location].enabled) ctx.addIssue({ code: "custom", path: ["location"], message: "That location isn't available." })
    if (value.location === "yours" && !value.address) ctx.addIssue({ code: "custom", path: ["address"], message: "Add the address." })
  })

export type PartnerLeadInput = z.infer<typeof PARTNER_LEAD_SCHEMA>

/** The table columns that come from the client's answers. */
export function partnerLeadValues(input: PartnerLeadInput) {
  // An address is stored only when the partner is travelling to it.
  const address = input.location === "yours" ? input.address : null
  return {
    place: input.place,
    lives: input.lives,
    need: input.need,
    class_key: yadClassKey(input),
    group_size: input.group,
    price_cents: yadPriceCents(input.place, input.need, input.group),
    location: input.location,
    address_line1: address?.line1 ?? null,
    address_line2: address?.line2 || null,
    city: address?.city ?? null,
    state: address?.state ?? null,
    zip: address?.zip ?? null,
    name: input.name,
    email: input.email,
    mobile: input.mobile,
    utm: input.utm,
  }
}

export interface PartnerLeadSummary {
  className: string
  group: string
  price: string
  location: string
  address: string | null
}

/** One wording for the emails, the staff list and the introduction. */
export function describePartnerLead(row: {
  class_key: string
  group_size: string | null
  price_cents: number | null
  location: string
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  zip: string | null
}): PartnerLeadSummary {
  const classKey = row.class_key as YadClassKey
  const group = row.group_size as YadGroup | null
  const place = YAD_LOCATION[row.location as YadLocation]
  return {
    className: YAD_CLASS_LABEL[classKey],
    group: group ? YAD_GROUP_LABEL[group] : "One person",
    price: yadPriceLabel(classKey, group, row.price_cents),
    location: row.location === "yours" ? "Client’s home or office" : `${place.name}, ${place.detail}`,
    address: row.address_line1
      ? `${[row.address_line1, row.address_line2].filter(Boolean).join(", ")}, ${row.city}, ${row.state} ${row.zip}`
      : null,
  }
}

/** The email staff send to YAD. Staff paste it; nothing goes to YAD on its own. */
export function partnerIntroduction(
  lead: { name: string; email: string; mobile: string } & Parameters<typeof describePartnerLead>[0]
): { subject: string; body: string } {
  const about = describePartnerLead(lead)
  return {
    subject: `New client for YAD: ${lead.name}`,
    body: [
      "Hi,",
      "",
      `I’d like to introduce ${lead.name}, who asked us to connect them with YAD for training.`,
      "",
      `Class: ${about.className}`,
      `Group: ${about.group}`,
      `Price shown: ${about.price}`,
      `Where: ${about.location}`,
      ...(about.address ? [`Address: ${about.address}`] : []),
      `Email: ${lead.email}`,
      `Mobile: ${lead.mobile}`,
      "",
      `${lead.name.split(/\s+/)[0]} agreed to share these details and will book with you and pay you directly. Could you reach out to agree on a date?`,
      "",
      "Thank you,",
      "Gun License NYC",
    ].join("\n"),
  }
}
