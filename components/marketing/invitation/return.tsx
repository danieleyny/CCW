"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Invitation } from "./invitation"

export function CheckoutReturn({ confirmed }: { confirmed: boolean }) {
  const router = useRouter()
  const [timeout, setTimeoutReached] = useState(false)
  useEffect(() => {
    if (confirmed) {
      window.history.replaceState(window.history.state, "", "/portal")
      return
    }
    const poll = setInterval(() => router.refresh(), 2000)
    const end = setTimeout(() => {
      clearInterval(poll)
      setTimeoutReached(true)
    }, 14000)
    return () => {
      clearInterval(poll)
      clearTimeout(end)
    }
  }, [confirmed, router])
  if (confirmed) return <Invitation sealed />
  return (
    <section
      role="status"
      className="mx-auto max-w-lg space-y-5 bg-[#F3EDE2] p-8"
    >
      <h1 className="font-display text-4xl">
        {timeout ? "Confirmation is taking longer" : "Confirming your payment"}
      </h1>
      <p>
        Please avoid another payment while we check. You can review your payment
        history or contact the team from your portal.
      </p>
      <a href="/portal" className="underline">
        Continue to my portal
      </a>
    </section>
  )
}
