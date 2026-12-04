"use client"
import { useActionState } from "react"
import { startGuardCheckout } from "@/app/portal/armed-guard/actions"
import { Button } from "@/components/ui/button"

export function GuardCheckoutButton() {
  const [state, action, pending] = useActionState(startGuardCheckout, {})
  return <form action={action} className="space-y-3">
    <Button type="submit" size="lg" disabled={pending}>{pending ? "Opening secure checkout…" : "Pay $1,000 and continue"}</Button>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
  </form>
}
