import { NextResponse, type NextRequest } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { runYearEnd } from "@/lib/marketing/year-end"
import { runReminders } from "@/lib/reminders"
import { runRenewals } from "@/lib/renewals"
import { runRetention } from "@/lib/retention"
import { createAdminClient } from "@/lib/supabase/admin"
import { retryEligibilityFollowups } from "@/lib/marketing/eligibility-followup"

/** Constant-time bearer-token comparison (SEC-24). */
function bearerMatches(header: string | null, secret: string): boolean {
  if (!header) return false
  const expected = `Bearer ${secret}`
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Daily automation endpoint (Vercel Cron — see vercel.json). Runs reminder
 * nudges, the renewal engine, and the retention sweep.
 *
 * V3-P0.5 — fails CLOSED: a deployment without CRON_SECRET refuses to run
 * (previously it was wide open). Local dev (NODE_ENV=development) stays open
 * for manual testing only.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    if (process.env.NODE_ENV !== "development") {
      return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 })
    }
  } else {
    if (!bearerMatches(request.headers.get("authorization"), secret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
  }

  // Existing authenticated hourly trigger. Only two date-limited runs do work.
  await runYearEnd().then(result => {
    if (result) console.info("[year-end]", result)
  }).catch(() => console.error("[year-end] campaign failed"))

  try {
    const [reminders, renewals] = await Promise.all([runReminders(), runRenewals()])

    // Retention runs in its own catch, not inside the Promise.all: a failure in
    // a sweep that is OFF by default must never take the reminder run — the
    // thing that actually nudges applicants — down with it.
    let retention: Awaited<ReturnType<typeof runRetention>> | { error: string }
    try {
      retention = await runRetention(createAdminClient())
    } catch (err) {
      console.error("[cron] retention failed:", err)
      retention = { error: "retention failed" }
    }

    // Retry only follow-ups that were already claimed during an eligibility
    // submission but could not be delivered. Keep this isolated so marketing
    // delivery can never take operational case reminders down.
    let eligibilityFollowups: Awaited<ReturnType<typeof retryEligibilityFollowups>> | { error: string }
    try {
      eligibilityFollowups = await retryEligibilityFollowups(createAdminClient())
    } catch (err) {
      console.error("[cron] eligibility follow-up retry failed:", err)
      eligibilityFollowups = { error: "eligibility follow-up retry failed" }
    }

    return NextResponse.json({ ok: true, reminders, renewals, retention, eligibilityFollowups })
  } catch (err) {
    console.error("[cron] failed:", err)
    return NextResponse.json({ ok: false, error: "Cron failed" }, { status: 500 })
  }
}
