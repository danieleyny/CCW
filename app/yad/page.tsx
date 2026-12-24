import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import { YadFlow } from "@/components/yad/yad-flow"
import { YAD_LIVE, YAD_NAME, yadLocationFrom } from "@/content/training/yad"
import { validPreviewCookie, YAD_COOKIE } from "@/lib/yad-preview/access"
import s from "./gate.module.css"

export const dynamic = "force-dynamic"
export const viewport: Viewport = { themeColor: "#14254A", viewportFit: "cover" }
export const metadata: Metadata = YAD_LIVE
  ? {
      title: `Carry classes with ${YAD_NAME}`,
      description: `Find your NYC or New Jersey carry class or renewal with ${YAD_NAME}. Answer a few questions and we’ll introduce you.`,
      alternates: { canonical: "/yad" },
    }
  : { title: "Private training preview", robots: { index: false, follow: false, noarchive: true } }

const ERRORS: Record<string, string> = {
  wait: "Too many attempts. Please wait before trying again.",
  unavailable: "The preview is temporarily unavailable.",
}

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; train?: string }> }) {
  const { error, train } = await searchParams
  if (YAD_LIVE || validPreviewCookie((await cookies()).get(YAD_COOKIE)?.value)) return <YadFlow train={yadLocationFrom(train) ?? undefined} />
  return (
    <main className={s.gate}>
      <form action="/yad/unlock" method="post" className={s.card}>
        <h1>Private preview</h1>
        <p>This page is still being tested. Enter the four-digit PIN to continue.</p>
        <label htmlFor="pin">Preview PIN</label>
        <input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{4}"
          minLength={4}
          maxLength={4}
          required
          aria-describedby={error ? "pin-error" : undefined}
        />
        {error ? (
          <p id="pin-error" className={s.error} role="alert">
            {ERRORS[error] ?? "That PIN wasn’t recognized. Please try again."}
          </p>
        ) : null}
        <button type="submit">Open the preview</button>
      </form>
    </main>
  )
}
