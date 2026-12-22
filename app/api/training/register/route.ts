import { getTrainingClassForStaff } from "@/lib/training/server"
import { sendTrainingRequestEmails } from "@/lib/training/email"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { TRAINING_REGISTRATION_SCHEMA } from "@/lib/training/types"
import { clientIpFrom, rateLimit } from "@/lib/rate-limit"

export async function POST(request: NextRequest) {
  if (!await rateLimit(`training-register:${clientIpFrom(request.headers)}`, 6, 10 * 60_000)) {
    return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 })
  }
  const parsed = TRAINING_REGISTRATION_SCHEMA.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Check your name, email, mobile number and note (500 characters maximum).", fields: parsed.error.flatten().fieldErrors }, { status: 400 })
  const input = parsed.data
  // Public requests have no direct table access. Only validated fields are inserted.
  const db = createAdminClient()
  const course = await getTrainingClassForStaff(input.classId)
  const first = course?.sessions?.slice().sort((a, b) => a.date.localeCompare(b.date))[0]
  if (!course || course.status !== "open" || !first || new Date(`${first.date}T${first.start}:00-05:00`).getTime() <= Date.now() || (course.registration_closes_at && new Date(course.registration_closes_at).getTime() <= Date.now())) {
    return NextResponse.json({ error: "This class is no longer open for registration." }, { status: 409 })
  }
  const values = {
    class_id: course.id, status: "requested", first_name: input.firstName, last_name: input.lastName,
    email: input.email, mobile_phone: input.mobilePhone, note: input.note || null, sms_opt_in: input.smsOptIn,
  }
  // Postgres serializes capacity checks and enforces one request per class/email.
  const { error } = await db.from("training_registrations").insert(values)
  if (error?.code === "23505") return NextResponse.json({ error: "We already have a request for this email and class." }, { status: 409 })
  if (error?.code === "P0001") return NextResponse.json({ error: "Class unavailable. Refresh to see the waitlist." }, { status: 409 })
  if (error) return NextResponse.json({ error: "Unable to save your request." }, { status: 500 })
  await sendTrainingRequestEmails({ registration: values, course })
  return NextResponse.json({ ok: true })
}
