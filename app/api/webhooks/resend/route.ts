import { NextResponse, type NextRequest } from "next/server"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  recordReferenceDeliveryByProviderId,
  type ReferenceDeliveryStatus,
} from "@/lib/references/delivery"

const eventStatus: Partial<Record<string, ReferenceDeliveryStatus>> = {
  "email.scheduled": "scheduled",
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
  "email.suppressed": "suppressed",
}

function eventDetail(data: unknown): string | null {
  if (!data || typeof data !== "object") return null
  const row = data as Record<string, unknown>
  for (const key of ["bounce", "failed", "suppressed"]) {
    const value = row[key]
    if (!value || typeof value !== "object") continue
    const detail = value as Record<string, unknown>
    if (typeof detail.message === "string") return detail.message
    if (typeof detail.reason === "string") return detail.reason
  }
  return null
}

/**
 * Signed Resend delivery events. The raw request body is required for signature
 * verification; parsing and re-stringifying it would invalidate the signature.
 */
export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET
  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 })
  }

  const id = request.headers.get("svix-id")
  const timestamp = request.headers.get("svix-timestamp")
  const signature = request.headers.get("svix-signature")
  if (!id || !timestamp || !signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 })
  }

  try {
    const payload = await request.text()
    const event = new Resend(process.env.RESEND_API_KEY).webhooks.verify({
      payload,
      headers: { id, timestamp, signature },
      webhookSecret,
    })
    const status = eventStatus[event.type]
    if (!status || !("email_id" in event.data)) {
      return NextResponse.json({ ok: true, matched: false })
    }

    const result = await recordReferenceDeliveryByProviderId(
      createAdminClient(),
      event.data.email_id,
      status,
      {
        occurredAt: event.created_at,
        detail: eventDetail(event.data),
      }
    )
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    console.error("[resend-webhook] rejected event", error)
    return NextResponse.json({ error: "Invalid webhook" }, { status: 400 })
  }
}
