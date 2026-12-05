"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

export function GuardPaymentPending() {
  const router = useRouter()
  const [delayed, setDelayed] = useState(false)

  useEffect(() => {
    const interval = window.setInterval(() => router.refresh(), 3000)
    const timeout = window.setTimeout(() => {
      window.clearInterval(interval)
      setDelayed(true)
    }, 60000)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [router])

  return <div className="mx-auto max-w-xl space-y-4" role="status" aria-live="polite">
    <h1 className="font-display text-3xl">Checking your payment</h1>
    {delayed ? <>
      <p>Payment confirmation is taking longer than expected. Please don&apos;t pay again. Check again or contact our team for help.</p>
      <button type="button" onClick={() => router.refresh()} className="rounded-md bg-brass px-5 py-3 font-semibold text-brand-foreground">Check again</button>
      <p><a className="underline" href="mailto:gunlicensenyc@gmail.com">Email our team</a></p>
    </> : <p>We&apos;re confirming your payment. Your intake will open automatically as soon as it&apos;s confirmed. Please don&apos;t pay again.</p>}
  </div>
}
