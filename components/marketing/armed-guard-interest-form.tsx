"use client"

import { useActionState } from "react"
import { submitGuardInterest } from "@/app/(marketing)/armed-guard-interest/actions"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const selectClass = "h-11 w-full rounded-md border border-hairline-strong bg-surface-3 px-3 text-sm text-foreground"

function YesNoUnsure({ id, label }: { id: string; label: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <select className={selectClass} id={id} name={id} defaultValue="" required>
        <option value="" disabled>Select one</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
        <option value="unsure">Not sure</option>
      </select>
    </div>
  )
}

export function ArmedGuardInterestForm() {
  const [state, action, pending] = useActionState(submitGuardInterest, {})
  if (state.ok) return (
    <div role="status" className="rounded-xl border border-ok/30 bg-ok/8 p-6">
      <h2 className="font-display text-2xl">Your request is in.</h2>
      {state.signinSent ? (
        <p className="mt-3 text-text-mid">Check your email for a secure sign-in link. After signing in, you can continue your enrollment. No payment has been taken yet.</p>
      ) : (
        <p className="mt-3 text-text-mid">We couldn&apos;t send your sign-in link just now. Our team will contact you to help you continue. No payment has been taken.</p>
      )}
    </div>
  )
  return (
    <form action={action} className="space-y-5">
      <HoneypotField />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="name">Full name</Label><Input id="name" name="name" required maxLength={120} autoComplete="name" /></div>
        <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" /></div>
        <div className="space-y-2"><Label htmlFor="phone">Phone number</Label><Input id="phone" name="phone" type="tel" required maxLength={40} autoComplete="tel" /></div>
        <div className="space-y-2"><Label htmlFor="employer">Security employer</Label><Input id="employer" name="employer" required maxLength={160} /></div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="residence">Where do you live?</Label>
          <select className={selectClass} id="residence" name="residence" defaultValue="" required>
            <option value="" disabled>Select one</option>
            <option value="nyc">New York City</option>
            <option value="ny_outside">New York State, outside NYC</option>
            <option value="outside_ny">Outside New York State</option>
          </select>
        </div>
        <YesNoUnsure id="guardRegistration" label="Do you have a current NY security guard registration?" />
        <YesNoUnsure id="pistolLicense" label="Do you currently hold a pistol license?" />
        <div className="sm:col-span-2"><YesNoUnsure id="employerSupport" label="Is your employer prepared to support an armed assignment?" /></div>
      </div>
      <p className="text-sm text-text-mid">Please don’t include identification numbers, medical details, or legal history in this form.</p>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Sending…" : "Continue"}</Button>
    </form>
  )
}
