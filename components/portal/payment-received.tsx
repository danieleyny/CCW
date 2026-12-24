"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CheckCircle2 } from "lucide-react"
import { paymentLanded } from "@/app/portal/enroll/actions"

/** Shown the moment someone comes back from paying, until the portal opens. */
export function PaymentReceived({ recorded }: { recorded: boolean }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    let tries = 0
    let timer = setTimeout(async function check() {
      const open = recorded || (await paymentLanded().catch(() => false))
      // A full load, so the portal's menu replaces this page's plain header.
      if (open) return window.location.replace("/portal")
      if (++tries === 8) setSlow(true)
      timer = setTimeout(check, tries < 8 ? 2000 : 6000)
    }, 1800)
    return () => clearTimeout(timer)
  }, [recorded])

  return (
    <div className="mx-auto max-w-md py-16 text-center" role="status">
      <CheckCircle2 className="mx-auto size-12 text-ok" aria-hidden />
      <h1 className="mt-5 font-display text-3xl font-semibold">Payment received</h1>
      <p className="mt-2 text-text-mid">
        {slow
          ? "Your payment went through. Opening your account is taking longer than usual, and you don’t need to pay again."
          : "We’re opening your account now."}
      </p>
      {slow && (
        <Link href="/contact" className="mt-5 inline-block font-semibold underline">
          Contact us
        </Link>
      )}
    </div>
  )
}
