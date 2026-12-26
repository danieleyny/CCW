import { NextResponse, type NextRequest } from "next/server"
import { cookies } from "next/headers"
import { YAD_CONSENT, YAD_LIVE, YAD_PARTNER } from "@/content/training/yad"
import { clientIpFrom, rateLimit } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { PARTNER_LEAD_SCHEMA, partnerLeadValues } from "@/lib/training/partner-lead"
import { credited } from "@/lib/lead-source"
import { readFound } from "@/lib/lead-source-server"
import { sendPartnerLeadEmails } from "@/lib/training/partner-lead-email"
import { validPreviewCookie, YAD_COOKIE } from "@/lib/yad-preview/access"

export const dynamic = "force-dynamic"

const DAY = 24 * 60 * 60 * 1000

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

/**
 * Save a YAD class request. It lives under /yad because the preview cookie is
 * scoped to that path, so the PIN protects this route as well as the page.
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return reply(403, { error: "Invalid request." })
  if (!YAD_LIVE && !validPreviewCookie((await cookies()).get(YAD_COOKIE)?.value)) return reply(401, { error: "The preview has ended. Enter the PIN again." })
  if (!(await rateLimit(`yad-request:${clientIpFrom(request.headers)}`, 6, 10 * 60_000))) return reply(429, { error: "Please wait a few minutes before trying again." })

  const parsed = PARTNER_LEAD_SCHEMA.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return reply(400, { error: "Please check your answers.", field: parsed.error.issues[0]?.path[0] ?? null })
  // A filled trap field means a bot. Look successful and keep nothing.
  if (parsed.data.website) return reply(200, { ok: true })

  const values = partnerLeadValues(parsed.data)
  const now = new Date()
  // Service role: visitors have no access to this table. Every value written
  // here is validated above or worked out by the server.
  const db = createAdminClient()
  try {
    const { data: recent, error: lookupError } = await db
      .from("training_partner_leads")
      .select("id")
      .eq("partner", YAD_PARTNER)
      .eq("email", values.email)
      .eq("class_key", values.class_key)
      .eq("is_test", !YAD_LIVE)
      .gte("created_at", new Date(now.getTime() - DAY).toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    if (lookupError) throw lookupError
    // Someone may have found us days ago and only opened this page today.
    const found = await readFound()
    const record = {
      ...values,
      utm: { ...values.utm, ...(found ? { found: credited(found) } : {}) },
      consent_text: YAD_CONSENT,
      consented_at: now.toISOString(),
      updated_at: now.toISOString(),
    }
    const { error } = recent
      ? await db.from("training_partner_leads").update(record).eq("id", recent.id)
      : await db.from("training_partner_leads").insert({ ...record, partner: YAD_PARTNER, is_test: !YAD_LIVE })
    if (error) throw error
    await sendPartnerLeadEmails(parsed.data, { repeat: Boolean(recent) }).catch(() => console.error("[yad] a request was saved but an email was not sent"))
    return reply(200, { ok: true })
  } catch (error) {
    // Code only: the message can contain the client's details.
    console.error("[yad] request not saved", { code: (error as { code?: string })?.code ?? "unknown" })
    return reply(500, { error: "That didn’t send." })
  }
}
