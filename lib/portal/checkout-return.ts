import "server-only"
import { getStripe } from "@/lib/stripe"

/**
 * Stripe takes the money a moment before its webhook tells us. Ask Stripe
 * directly, so nobody who has just paid is shown a button to pay again.
 */
export async function paidAtStripe(caseId: string, sessionIds: (string | null | undefined)[]): Promise<boolean> {
  const stripe = getStripe()
  if (!stripe) return false
  const ids = [...new Set(sessionIds)].filter((id): id is string => !!id?.startsWith("cs_"))
  const checks = await Promise.all(
    ids.map((id) =>
      stripe.checkout.sessions
        .retrieve(id)
        .then((session) => session.metadata?.case_id === caseId && session.payment_status === "paid")
        .catch(() => false)
    )
  )
  return checks.includes(true)
}
