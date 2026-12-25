import { NextResponse } from "next/server"
import { loadOpenDays } from "@/lib/consult-availability"

/** The days and times still open for a consultation. Nothing about who has the others. */
export async function GET() {
  try {
    return NextResponse.json({ days: await loadOpenDays() }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("[call-times]", error)
    return NextResponse.json({ days: [] }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}

export const dynamic = "force-dynamic"
