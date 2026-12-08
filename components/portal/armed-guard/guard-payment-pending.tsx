"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import styles from "./guard-payment-state.module.css"

export function GuardPaymentPending() {
  const router = useRouter()
  const [delayed, setDelayed] = useState(false)

  useEffect(() => {
    try { sessionStorage.setItem("gln-ag-pending", String(Date.now())) } catch { /* storage may be disabled */ }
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

  return <div className={styles.state} role="status" aria-live="polite">
    <div className={styles.spinner} aria-hidden="true" />
    <h2>Confirming your payment…</h2>
    {delayed ? <>
      <p>Payment confirmation is taking longer than expected. Please don&apos;t pay again. Check again or contact our team for help.</p>
      <button type="button" onClick={() => router.refresh()} className={styles.button}>Check again</button>
      <p><a className="underline" href="mailto:gunlicensenyc@gmail.com">Email our team</a></p>
    </> : <p>This usually takes a few seconds. Please don&apos;t pay again.</p>}
  </div>
}
