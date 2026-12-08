"use client"
import { useActionState, useEffect, useRef, useState } from "react"
import { LoaderCircle } from "lucide-react"
import { createGuardAccount } from "@/app/(marketing)/armed-guard-interest/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordField } from "@/components/auth/password-field"
import styles from "@/components/marketing/armed-guard/armed-guard.module.css"
import { MORPH_KEY, saveMorphSnapshot } from "@/components/armed-guard/stage/morph-snapshot"

export function GuardSignInForm() {
  const [state, action, pending] = useActionState(createGuardAccount, {})
  const [email, setEmail] = useState("")
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!pending && state.error) {
      const stage = formRef.current?.closest<HTMLElement>("[data-guard-stage]")
      if (stage) delete stage.dataset.leaving
      try { sessionStorage.removeItem(MORPH_KEY) } catch { /* storage can be disabled */ }
    }
  }, [pending, state.error])
  return <form ref={formRef} action={action} onSubmit={event => saveMorphSnapshot(event.currentTarget)} className={styles.signupForm}>
    <HoneypotField />
    <Label htmlFor="guard-return-email">Your email address</Label>
    <Input id="guard-return-email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
    <div className={styles.passwordGrid}>
    <PasswordField id="guard-password" name="password" label="Create password" autoComplete="new-password" required showStrength />
    <PasswordField id="guard-confirm-password" name="confirmPassword" label="Confirm password" autoComplete="new-password" required />
    </div>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button type="submit" disabled={pending} className={styles.submitButton}>{pending ? <><LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Creating account…</> : <>Create account and continue to payment <span aria-hidden="true">→</span></>}</Button>
  </form>
}
