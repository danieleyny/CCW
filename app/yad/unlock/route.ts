import { NextResponse, type NextRequest } from "next/server"
import { checkPin, makePreviewCookie, YAD_COOKIE } from "@/lib/yad-preview/access"
import { clientIpFrom, rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== request.nextUrl.origin) return new Response("Invalid request", { status: 403 })
  // Use the existing shared, fail-closed production limiter. A global cap also
  // bounds distributed guessing of this deliberately short, preview-only PIN.
  const allowed = await rateLimit("yad-preview:global", 100, 60 * 60 * 1000)
    && await rateLimit(`yad-preview:${clientIpFrom(request.headers)}`, 5, 15 * 60 * 1000)
  const redirect = (error: string) => NextResponse.redirect(new URL(`/yad?error=${error}`, request.url), 303)
  if (!allowed) return redirect("wait")
  const data = await request.formData()
  const raw = data.get("pin")
  if (typeof raw !== "string" || !checkPin(raw)) return redirect("invalid")
  const session = makePreviewCookie()
  if (!session) return redirect("unavailable")
  const response = NextResponse.redirect(new URL("/yad", request.url), 303)
  response.cookies.set(YAD_COOKIE, session, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/yad", maxAge: 4 * 60 * 60 })
  response.headers.set("Cache-Control", "no-store")
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive")
  return response
}
