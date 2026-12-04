"use client"
import { useActionState } from "react"
import { prepareGuardEnrollment } from "@/app/portal/armed-guard/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const selectClass = "h-11 w-full rounded-md border border-hairline-strong bg-surface-3 px-3 text-sm text-foreground"
export function GuardEnrollmentForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState(prepareGuardEnrollment, {})
  const select = (id: string, label: string) => (
    <div className="space-y-2"><Label htmlFor={id}>{label}</Label>
      <select className={selectClass} id={id} name={id} defaultValue={initial[id] ?? ""} required>
        <option value="" disabled>Select one</option><option value="yes">Yes</option>
        <option value="no">No</option><option value="unsure">Not sure</option>
      </select>
    </div>
  )
  return <form action={action} className="space-y-5">
    <div className="space-y-2"><Label htmlFor="employer">Security employer</Label><Input id="employer" name="employer" maxLength={160} defaultValue={initial.employer ?? ""} required /></div>
    <div className="space-y-2"><Label htmlFor="residence">Where do you live?</Label>
      <select className={selectClass} id="residence" name="residence" defaultValue={initial.residence ?? ""} required>
        <option value="" disabled>Select one</option><option value="nyc">New York City</option>
        <option value="ny_outside">New York State, outside NYC</option><option value="outside_ny">Outside New York State</option>
      </select>
    </div>
    {select("employerSupport", "Is your employer prepared to support an armed assignment?")}
    {select("guardRegistration", "Do you have a current NY security guard registration?")}
    {select("pistolLicense", "Do you currently hold a pistol license?")}
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    <Button type="submit" disabled={pending}>{pending ? "Preparing…" : "Continue to payment"}</Button>
  </form>
}
