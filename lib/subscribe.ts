import crypto from "node:crypto"
import { renderEmail } from "@/lib/email/template"
import { BRANDS, type BrandKey } from "@/config/brands"
import { itemsIn, type ChecklistGroup } from "@/lib/checklist"

/**
 * V5b Workstream A — shared subscribe helpers. No `server-only` so the verify
 * harness can import the token functions.
 */
export const SUBSCRIBE_OFFERS = ["fit-report", "reciprocity-card", "law-watch", "checklist"] as const
export type SubscribeOffer = (typeof SUBSCRIBE_OFFERS)[number]

// One HMAC secret. SEC-21 — fail CLOSED in production: without SUBSCRIBE_SECRET
// the code must NOT fall back to a well-known constant, or anyone could forge an
// unsubscribe token for any subscriber. The dev constant survives only outside
// production so local/test flows keep working.
function secret(): string {
  const s = process.env.SUBSCRIBE_SECRET
  if (s) return s
  if (process.env.NODE_ENV === "production") {
    throw new Error("SUBSCRIBE_SECRET is not configured")
  }
  return "carry-subscribe-dev-secret"
}

/** `<id>.<hmac>` — a one-click, no-login unsubscribe token. */
export function unsubToken(id: string): string {
  const sig = crypto.createHmac("sha256", secret()).update(id).digest("base64url")
  return `${id}.${sig}`
}

/** Return the subscriber id if the token's HMAC is valid, else null. */
export function verifyUnsub(token: string): string | null {
  const dot = token.lastIndexOf(".")
  if (dot <= 0) return null
  const id = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  const expected = crypto.createHmac("sha256", secret()).update(id).digest("base64url")
  // constant-time compare
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return null
  return crypto.timingSafeEqual(a, b) ? id : null
}

/** Comma-separated allowlist of origins permitted to POST cross-origin. */
export function allowedOrigins(): string[] {
  return (process.env.SUBSCRIBE_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

const OFFER_COPY: Record<SubscribeOffer, { subject: string; line: string }> = {
  "fit-report": { subject: "Your Gun License NYC fit report", line: "Here's the report you requested." },
  "reciprocity-card": { subject: "Your reciprocity card", line: "Here's your reciprocity summary." },
  "law-watch": {
    subject: "You're on Law Watch",
    line: "We'll email you when a NYC carry requirement actually changes — the authority, what changed, and where to read it. Nothing else.",
  },
  checklist: { subject: "Your NYC gun license checklist", line: "Here is everything you gather before you file." },
}

export function offerSubject(offer: SubscribeOffer, brand: BrandKey): string {
  return OFFER_COPY[offer].subject.replace("Gun License NYC", BRANDS[brand].name)
}

export function offerEmail(offer: SubscribeOffer, unsubUrl: string, brand: BrandKey): { html: string; text: string } {
  const { subject, line } = OFFER_COPY[offer]
  return renderEmail({
    brand,
    preheader: line,
    heading: subject.replace("Gun License NYC", BRANDS[brand].name),
    paragraphs: [line],
    recipientReason: `You received this because you requested it from ${BRANDS[brand].name}.`,
    unsubscribeUrl: unsubUrl,
  })
}

/** The checklist itself, with what they already have marked. */
export function checklistEmail(groups: ChecklistGroup[], have: string[], pageUrl: string, unsubUrl: string, brand: BrandKey): { html: string; text: string } {
  const items = itemsIn(groups)
  const packed = items.filter((item) => have.includes(item.code)).length
  const { line } = OFFER_COPY.checklist
  return renderEmail({
    brand,
    preheader: line,
    heading: offerSubject("checklist", brand),
    paragraphs: [
      packed === items.length
        ? `You have all ${items.length} things on your list. You review and submit your own application.`
        : packed
          ? `You have ${packed} of the ${items.length} things on your list. The rest are still open below.`
          : `There are ${items.length} things to gather. Check them off as you get them.`,
    ],
    lists: groups.map(({ title, items }) => ({ title, items: items.map(({ code, name, hint }) => ({ text: name, note: hint, checked: have.includes(code) })) })),
    cta: { label: "Open my checklist", url: pageUrl },
    footnote: "Some people need a few more records, for example after an arrest, an order of protection or a name change. The checklist page explains each one.",
    recipientReason: `You received this because you requested it from ${BRANDS[brand].name}.`,
    unsubscribeUrl: unsubUrl,
  })
}
