"use client"
import { useActionState } from "react"
import { resendGuardSignIn } from "@/app/(marketing)/armed-guard-interest/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function GuardSignInForm() {
  const [state, action, pending] = useActionState(resendGuardSignIn, {})
  if (state.ok) return <p role="status" className="text-sm">Check your email for a secure link to verify your address and continue.</p>
  return <form action={action} className="space-y-3">
    <HoneypotField />
    <Label htmlFor="guard-return-email">Your email address</Label>
    <Input id="guard-return-email" name="email" type="email" autoComplete="email" required />
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Continue with email"}</Button>
  </form>
}
