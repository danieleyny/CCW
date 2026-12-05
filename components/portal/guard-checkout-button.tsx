"use client"
import { useActionState } from "react"
import { startGuardCheckout } from "@/app/portal/armed-guard/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function GuardCheckoutButton() {
  const [state, action, pending] = useActionState(startGuardCheckout, {})
  return <form action={action} className="space-y-3">
    <div className="space-y-2"><Label htmlFor="discountCode">Discount code (optional)</Label>
      <Input id="discountCode" name="discountCode" autoComplete="off" maxLength={64} />
    </div>
    <Button type="submit" size="lg" disabled={pending}>{pending ? "Opening secure checkout…" : "Continue to secure checkout"}</Button>
    <p className="text-sm text-text-mid">Review the final amount in Stripe before you pay.</p>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
  </form>
}
