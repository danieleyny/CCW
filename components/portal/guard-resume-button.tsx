"use client"
import { useActionState } from "react"
import { resumeDirectGuardEnrollment } from "@/app/portal/armed-guard/actions"
import { Button } from "@/components/ui/button"

export function GuardResumeButton() {
  const [state, action, pending] = useActionState(resumeDirectGuardEnrollment, {})
  return <form action={action} className="space-y-3">
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button disabled={pending}>{pending ? "Preparing…" : "Continue to payment"}</Button>
  </form>
}
