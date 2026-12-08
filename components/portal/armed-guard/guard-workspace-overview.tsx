import Link from "next/link"
import { ArrowRight, Check, FileText, MessageCircle, ShieldCheck } from "lucide-react"

type IntakeState = "complete" | "incomplete" | "unavailable"
type ChecklistState = "ready" | "review" | "unavailable"

/** Progress describes observed case state; it never infers licensing or approval. */
export function GuardWorkspaceOverview({
  firstName,
  intake,
  checklist,
  waived,
  completed,
  total,
}: {
  firstName: string
  intake: IntakeState
  checklist: ChecklistState
  waived: boolean
  completed: number
  total: number
}) {
  const phase = intake === "unavailable" || checklist === "unavailable"
    ? "We couldn't load all of your progress. Refresh this page or message your team."
    : intake === "incomplete"
      ? "Start with your intake. Your answers save as you go."
      : checklist === "ready"
        ? "Your checklist is ready. Open each item for instructions and next steps."
        : "Your intake is saved. Your team will review your employer information and application category."
  const steps = [
    { label: "Enrollment", detail: waived ? "Service fee waived" : "Payment confirmed", status: "done" },
    { label: "Your intake", detail: intake === "complete" ? "Answers saved" : intake === "unavailable" ? "Status unavailable" : "Tell us about yourself and your work", status: intake === "complete" ? "done" : intake === "unavailable" ? "upcoming" : "in_progress" },
    { label: "Team review", detail: checklist === "ready" ? "Checklist prepared" : checklist === "unavailable" ? "Status unavailable" : "Employer and category", status: checklist === "ready" ? "done" : intake === "complete" ? "in_progress" : "upcoming" },
    { label: "Your checklist", detail: checklist === "ready" ? "Work through your items" : "Prepared after review", status: checklist === "ready" ? "in_progress" : "upcoming" },
  ]
  const next = intake === "incomplete"
    ? { href: "/portal/intake", label: "Continue my intake" }
    : intake === "unavailable" || checklist === "unavailable"
      ? { href: "/portal/messages", label: "Message my team" }
      : checklist === "ready"
        ? { href: "#guard-checklist", label: "View my checklist" }
        : { href: "#employer-documents", label: "View employer paperwork" }

  return (
    <>
      <section className="concierge-hero" aria-labelledby="guard-workspace-heading">
        <div className="concierge-hero-top">
          <div className="concierge-hero-copy">
            <p className="concierge-hero-eyebrow">Your armed guard workspace</p>
            <h1 id="guard-workspace-heading" className="concierge-hero-title">Welcome{firstName ? `, ${firstName}` : ""}.</h1>
            <p className="concierge-hero-lede">{phase} You stay in control and submit your own application.</p>
            <Link href={next.href} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-brass px-5 text-sm font-semibold text-brand-foreground hover:bg-brass/90">
              {next.label}<ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className="concierge-hero-stats">
            <div className="concierge-hero-stat">
              <span className="concierge-hero-ring" style={{ "--concierge-progress": "360deg" } as React.CSSProperties} aria-hidden><ShieldCheck className="size-7" /></span>
              <span className="concierge-hero-stat-label">{waived ? "Fee waived" : "Payment confirmed"}</span>
            </div>
            {checklist === "ready" && total > 0 && <div className="concierge-hero-stat" aria-label={`${completed} of ${total} checklist items complete`} style={{ "--concierge-progress": `${Math.min(360, (completed / total) * 360)}deg` } as React.CSSProperties}>
              <span className="concierge-hero-ring"><span className="concierge-hero-ring-number"><span className="concierge-hero-ring-value">{completed}</span><small className="concierge-hero-ring-total">/{total}</small></span></span>
              <span className="concierge-hero-stat-label">Checklist items complete</span>
            </div>}
          </div>
        </div>
        <div className="concierge-milestones">
          <p className="concierge-milestones-label">Your path, one step at a time</p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => <li key={step.label} data-status={step.status} className="group flex items-start gap-3 text-sm">
              <span className="concierge-milestone-dot shrink-0 group-data-[status=done]:border-transparent group-data-[status=done]:bg-white group-data-[status=done]:text-brand group-data-[status=in_progress]:border-brass group-data-[status=in_progress]:text-brass" aria-hidden>{step.status === "done" ? <Check className="size-4" /> : index + 1}</span>
              <span className="concierge-milestone-copy"><strong>{step.label}</strong><small>{step.detail}</small></span>
            </li>)}
          </ol>
        </div>
      </section>
      <div className="grid gap-3 sm:grid-cols-3" aria-label="Quick links">
        <Link href="/portal/intake" className="flex min-h-14 items-center gap-3 rounded-lg border border-hairline bg-card p-4 text-sm font-semibold hover:border-brass"><ShieldCheck className="size-5 text-brass" aria-hidden /> Your intake</Link>
        <Link href="#documents" className="flex min-h-14 items-center gap-3 rounded-lg border border-hairline bg-card p-4 text-sm font-semibold hover:border-brass"><FileText className="size-5 text-brass" aria-hidden /> Share documents</Link>
        <Link href="/portal/messages" className="flex min-h-14 items-center gap-3 rounded-lg border border-hairline bg-card p-4 text-sm font-semibold hover:border-brass"><MessageCircle className="size-5 text-brass" aria-hidden /> Message your team</Link>
      </div>
    </>
  )
}
