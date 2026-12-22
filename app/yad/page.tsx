import type { Metadata } from "next"
import { cookies } from "next/headers"
import { validPreviewCookie, YAD_COOKIE } from "@/lib/yad-preview/access"
import { YadPreview } from "./preview"
import s from "./yad.module.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Private training preview", robots: { index: false, follow: false, noarchive: true } }

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const authorized = validPreviewCookie((await cookies()).get(YAD_COOKIE)?.value)
  const { error } = await searchParams
  if (authorized) return <YadPreview />
  return <main className={s.gate}>
    <div className={s.gateCard}>
      <span className={s.gateEyebrow}>GUN LICENSE NYC <span aria-hidden="true">/</span> PRIVATE PREVIEW</span>
      <div className={s.mark} aria-hidden="true">✧</div>
      <h1>Something thoughtful<br /><em>is taking shape.</em></h1>
      <p>This page is being developed for a small group. Enter the four-digit preview PIN to continue.</p>
      <form action="/yad/unlock" method="post" className={s.pinForm}>
        <label htmlFor="pin">PREVIEW PIN</label>
        <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" minLength={4} maxLength={4} required aria-describedby={error ? "pin-error" : undefined} />
        {error && <p id="pin-error" className={s.pinError} role="alert">{error === "wait" ? "Too many attempts. Please wait before trying again." : error === "unavailable" ? "The preview is temporarily unavailable." : "That PIN wasn't recognized. Please try again."}</p>}
        <button type="submit">Open the preview <span aria-hidden="true">→</span></button>
      </form>
      <small>Private concept preview · Not accepting customer submissions</small>
    </div>
  </main>
}
