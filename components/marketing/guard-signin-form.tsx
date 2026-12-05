"use client"
import { useActionState, useState } from "react"
import { createGuardAccount } from "@/app/(marketing)/armed-guard-interest/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordField } from "@/components/auth/password-field"

export function GuardSignInForm() {
  const [state, action, pending] = useActionState(createGuardAccount, {})
  const [email, setEmail] = useState("")
  return <form action={action} className="space-y-4">
    <HoneypotField />
    <Label htmlFor="guard-return-email">Your email address</Label>
    <Input id="guard-return-email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-[50px] rounded-[11px] border-[1.5px] bg-white" required />
    <PasswordField id="guard-password" name="password" label="Create password" autoComplete="new-password" required showStrength />
    <PasswordField id="guard-confirm-password" name="confirmPassword" label="Confirm password" autoComplete="new-password" required />
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button type="submit" disabled={pending} className="h-[54px] w-full rounded-xl bg-[var(--accent)] text-white hover:bg-[var(--accent)]/90">{pending ? "Creating account…" : "Create account and continue"} <span aria-hidden="true" className="text-[var(--logo-gold)]">→</span></Button>
  </form>
}
