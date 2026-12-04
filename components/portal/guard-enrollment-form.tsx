"use client"
import { useActionState } from "react"
import { prepareGuardEnrollment } from "@/app/portal/armed-guard/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordField } from "@/components/auth/password-field"

export function GuardEnrollmentForm() {
  const [state, action, pending] = useActionState(prepareGuardEnrollment, {})
  return <form action={action} className="space-y-5">
    <div className="space-y-2"><Label htmlFor="fullName">Full name</Label>
      <Input id="fullName" name="fullName" autoComplete="name" maxLength={160} required />
    </div>
    <PasswordField name="password" autoComplete="new-password" required showStrength />
    <p className="text-sm text-text-mid">If you already have an account, this will replace its current password.</p>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button type="submit" disabled={pending}>{pending ? "Preparing…" : "Create account and continue"}</Button>
  </form>
}
