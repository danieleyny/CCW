"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Trash2, ShieldAlert, CheckCircle2, ArrowRight, ArrowLeft, Sparkles, Pencil, Compass, Check as CheckIcon, ChevronDown, LogOut } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  INTAKE_STEPS,
  SOCIAL_PLATFORMS,
  eligibilityGate,
  ageFromDob,
  formatLegalAddress,
  updateResidenceStreet,
  type WizardAnswers,
  type ArrestEntry,
  type QuestionAnswer,
  type SocialAccount,
} from "@/lib/intake/answers"
import type { SubmissionGuard } from "@/lib/intake/process"
import { checkHistory, applyPresentRadio } from "@/lib/intake/history-check"
import { DisclosureAssistant } from "@/components/portal/intake/disclosure-assistant"
import { HeightField } from "@/components/portal/intake/height-field"
import { DateOfBirthField } from "@/components/portal/intake/dob-field"
import { CountyInput } from "@/components/portal/county-input"
import { SectionHeader } from "@/components/portal/section-header"
import {
  eligibilityStepIssues,
  safeguardStepIssues,
  disclosureStepIssues,
  historyStepIssues,
  guardIdentityIssues,
  requiredReferences,
  applicablePortalDisclosures,
} from "@/lib/intake/schema"
import {
  PORTAL_DISCLOSURE_RANGE,
} from "@/lib/disclosures/portal-questions"
import {
  saveIntakeStep,
  completeIntake,
  updateDisclosureNarrative,
} from "@/app/portal/intake/actions"
import {
  detectSelfDesignation,
  selfDesignationMessage,
  SAFEGUARD_NOT_YOU_NOTE,
  type SelfDesignationField,
} from "@/lib/safeguard/self-designation"
import { SAFEGUARD_NY_RESIDENCY_ERROR, isNewYorkState } from "@/lib/safeguard/residency"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  APPLICATION_TYPE_LABELS,
  applicationTypeFromLegacy,
  isPremisesApplication,
  type ApplicationType,
} from "@/lib/application-types"
import { trackEvent } from "@/lib/analytics"
import { intakeAnalyticsPath } from "@/lib/armed-guard/intake-analytics"

interface Disclosure {
  id: string
  type: string
  narrative: string
  question_no: number | null
}

/** The applicant's own identity, used only to flag naming yourself as the safeguard person. */
export type ApplicantIdentity = { firstName: string; lastName: string; email: string; phone: string }

/** Which safeguard fields collide with the applicant. Intake collects the safeguard NAME
 *  as one field and no email, so only name + phone apply here. */
function safeguardSelfConflicts(a: WizardAnswers, applicant: ApplicantIdentity): SelfDesignationField[] {
  const toks = (a.safeguardName ?? "").trim().split(/\s+/).filter(Boolean)
  return detectSelfDesignation({
    applicant,
    safeguard: {
      firstName: toks[0],
      lastName: toks.length > 1 ? toks[toks.length - 1] : undefined,
      phone: a.safeguardPhone,
    },
  })
}

export function IntakeWizard({
  caseId,
  isRenewal = false,
  initialAnswers,
  initialStep,
  completed,
  disclosures,
  guard,
  aiEnabled = false,
  applicant,
  licenseTrack = null,
  applicationType = null,
  directGuard = false,
}: {
  caseId: string
  isRenewal?: boolean
  initialAnswers: WizardAnswers
  initialStep: number
  completed: boolean
  disclosures: Disclosure[]
  guard: SubmissionGuard | null
  aiEnabled?: boolean
  applicant: ApplicantIdentity
  /** The case's derived license_track — so a sponsored Carry Guard case is never
   *  labelled "Concealed carry" and its track can't be re-picked here (P1.2). */
  licenseTrack?: string | null
  /** Canonical NYPD application category selected before this interview. */
  applicationType?: ApplicationType | null
  directGuard?: boolean
}) {
  const router = useRouter()
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 1), 6))
  const [a, setAnswers] = useState<WizardAnswers>(initialAnswers)
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [eligReasons, setEligReasons] = useState<string[] | null>(null)
  const [attorneyReview, setAttorneyReview] = useState(false)
  const intakeSteps = isPremisesApplication(applicationType ?? applicationTypeFromLegacy(a))
    ? INTAKE_STEPS.map((item) =>
        item.n === 5 ? { ...item, label: "History & references" } : item
      )
    : INTAKE_STEPS
  // F5 — a completed applicant re-opening their answers to review/edit. Saving a
  // step is non-destructive; only finishing (generate → completeIntake) rebuilds.
  const [editing, setEditing] = useState(false)
  const [guardOverride, setGuardOverride] = useState<SubmissionGuard | null>(null)
  const [narrativeEdits, setNarrativeEdits] = useState<Record<string, string>>({})
  const [stepErrors, setStepErrors] = useState<string[]>([])

  const patch = (p: Partial<WizardAnswers>) => setAnswers((s) => ({ ...s, ...p }))

  // V3-P0.6 — inline per-step validation (mirrors the server-side rules).
  function issuesForStep(n: number): string[] {
    if (n === 1) {
      return eligibilityStepIssues(a, {
        licenseTrack: licenseTrack as
          | "concealed_carry"
          | "carry_guard"
          | "special_carry_guard"
          | "sponsored_unresolved"
          | undefined,
      })
    }
    if (n === 2 && directGuard) return guardIdentityIssues(a)
    // Step 3 — the safeguard person cannot be the applicant. Block Next while it conflicts.
    if (n === 3) return [...safeguardStepIssues(a), ...safeguardSelfConflicts(a, applicant).map(selfDesignationMessage)]
    if (n === 4) return disclosureStepIssues(a)
    if (n === 5) return historyStepIssues(a, { isRenewal, applicationType })
    return []
  }

  async function persist(next: number): Promise<boolean> {
    setSaving(true)
    try {
      const res = await saveIntakeStep(caseId, next, a)
      if (res && "error" in res && res.error) {
        toast.error(res.error)
        return false
      }
      return true
    } catch {
      toast.error("Couldn't save progress.")
      return false
    } finally {
      setSaving(false)
    }
  }

  // Physically send the user to the first offending field (it renders red once
  // stepErrors is non-empty). setTimeout, not rAF: rAF is throttled in hidden
  // tabs and can fire before React commits the invalid markers. The field's
  // scroll-margin-top (globals.css) keeps it clear of the sticky header.
  function scrollToFirstError() {
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>("[data-intake-invalid]")
      el?.scrollIntoView({ behavior: "smooth", block: "center" })
      el?.focus({ preventScroll: true })
    }, 50)
  }

  /** Jump back to an already-completed step from the "All steps" sheet. */
  function goToStep(n: number) {
    setStepErrors([])
    if (n <= step) setStep(n)
  }

  async function next() {
    const issues = issuesForStep(step)
    if (issues.length > 0) {
      setStepErrors(issues)
      scrollToFirstError()
      return
    }
    setStepErrors([])
    if (step === 1) {
      const gate = eligibilityGate(a)
      if (gate.blocked) {
        setEligReasons(gate.reasons)
        return
      }
      setEligReasons(null)
    }
    const n = Math.min(step + 1, 6)
    const ok = await persist(n)
    if (ok) setStep(n)
  }
  function back() {
    setStepErrors([])
    setStep((s) => Math.max(s - 1, 1))
  }

  async function generate() {
    setGenerating(true)
    try {
      const res = await completeIntake(caseId, a)
      if (res.error) {
        toast.error(res.error)
        return
      }
      if (res.blockedEligibility) {
        setAttorneyReview(true)
        return
      }
      if (res.validationErrors && res.validationErrors.length > 0) {
        setStepErrors(res.validationErrors)
        toast.error("Please review the specific items listed below.")
        return
      }
      setStepErrors([])
      setGuardOverride(res.guard)
      setEditing(false)
      trackEvent("intake_complete", {
        license_path: intakeAnalyticsPath(a, directGuard, licenseTrack),
      })
      toast.success(directGuard || licenseTrack === "sponsored_unresolved"
        ? "Your answers were saved. Your team will confirm your application category."
        : "Your personalized requirements were generated.")
      router.refresh()
    } catch {
      toast.error("Generation failed. Try again.")
    } finally {
      setGenerating(false)
    }
  }

  async function saveNarrative(id: string) {
    const text = narrativeEdits[id] ?? ""
    try {
      const g = await updateDisclosureNarrative(caseId, id, text)
      setGuardOverride(g)
      toast.success("Explanation saved.")
    } catch {
      toast.error("Couldn't save explanation.")
    }
  }

  const effGuard = guardOverride ?? guard

  // ── Completed: review + pre-submission gate ────────────────────────────────
  if (completed && !attorneyReview && !editing) {
    return (
      <div className="space-y-5">
        <div className="rounded-lg border bg-card p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-ok" />
            <h2 className="text-lg font-semibold">{directGuard ? "Your intake is complete" : "Requirements generated"}</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {directGuard ? "Your answers have been saved to your armed guard case. Your team will review your information and confirm the appropriate application category." : "Your personalized checklist is ready. Before we can assemble your filing pack, finish the items below."}
          </p>
        </div>

        {/* CONCIERGE Phase 1 — the fork. With the personalized checklist in hand,
            the ONE next move is deciding HOW we work together: Self-Guided (you
            drive) or Full Concierge (we drive). Everything downstream flows from
            that choice, so it comes before the checklist itself. */}
        {directGuard ? (
          <div className="brass-edge rounded-lg border border-brass/40 bg-brass/8 p-5">
            <h2 className="text-lg font-semibold">Continue in your armed guard workspace</h2>
            <p className="mt-1 text-sm text-text-mid">Share any documents you already have and follow your team&apos;s review there.</p>
            <Link href="/portal/armed-guard" className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-brass px-4 text-sm font-semibold text-brand-foreground">Open my workspace <ArrowRight className="size-4" /></Link>
          </div>
        ) : <ChoosePathCta />}

        {effGuard && (
          <div
            className={cn(
              "rounded-lg border p-4 text-sm",
              effGuard.ok
                ? "border-ok/30 bg-ok/10 text-ok"
                : "border-warn/30 bg-warn/10 text-warn"
            )}
          >
            {effGuard.ok ? (
              <span className="flex items-center gap-2">
                <CheckCircle2 className="size-4" /> Ready for staff QA — no blockers.
              </span>
            ) : (
              <div>
                <div className="flex items-center gap-2 font-medium">
                  <ShieldAlert className="size-4" /> {directGuard ? "What happens next:" : "Submission is blocked until:"}
                </div>
                <ul className="mt-1 list-disc pl-6">
                  {effGuard.blockers.map((b) => (
                    <li key={b.kind}>{b.detail}</li>
                  ))}
                  {effGuard.blockers.length === 0 && <li>We couldn&apos;t determine the remaining items. Please contact our team for help.</li>}
                </ul>
              </div>
            )}
          </div>
        )}

        {disclosures.length > 0 && (
          <div className="rounded-lg border bg-card p-5">
            <h3 className="engraved mb-3 text-text-low">
              Written explanations (required for each disclosure)
            </h3>
            <ul className="space-y-4">
              {disclosures.map((d) => {
                const val = narrativeEdits[d.id] ?? d.narrative
                const empty = !val || val.trim() === ""
                return (
                  <li key={d.id} className="rounded-md border border-hairline p-3">
                    <div className="mb-1 flex items-center gap-2 text-xs">
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-text-mid">
                        {d.type.replace(/_/g, " ")}
                        {d.question_no ? ` · Q${d.question_no}` : ""}
                      </span>
                      {empty && <span className="text-warn">needs explanation</span>}
                    </div>
                    <Textarea
                      rows={3}
                      defaultValue={d.narrative}
                      placeholder="Explain what happened, the outcome, and context…"
                      onChange={(e) =>
                        setNarrativeEdits((m) => ({ ...m, [d.id]: e.target.value }))
                      }
                    />
                    <div className="mt-2">
                      <Button size="sm" variant="outline" onClick={() => saveNarrative(d.id)}>
                        Save explanation
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setEditing(true)
              setStep(1)
            }}
          >
            <Pencil className="size-4" /> Review &amp; edit my answers
          </Button>
        </div>
      </div>
    )
  }

  // ── Attorney-review hard gate ──────────────────────────────────────────────
  if (attorneyReview) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger/10 p-6">
        <div className="flex items-center gap-2 text-danger">
          <ShieldAlert className="size-5" />
          <h2 className="text-lg font-semibold">Attorney review required</h2>
        </div>
        <p className="mt-2 text-sm text-text-mid">
          Based on your answers, your application needs a firearms-attorney review
          before any further spend. Our team will reach out — we&apos;ve flagged
          your case. You can still update your answers below.
        </p>
        <Button className="mt-4" variant="outline" onClick={() => setAttorneyReview(false)}>
          Back to my answers
        </Button>
      </div>
    )
  }

  // ── Wizard steps ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      <StepHeader step={step} steps={intakeSteps} onJump={goToStep} onExit={async () => { if (await persist(step)) router.push(directGuard ? "/portal/armed-guard" : "/portal") }} saving={saving} />

      <div className="space-y-5 pt-4">
        {editing && (
          <div className="rounded-md border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="size-4" /> You&apos;re editing answers you already submitted.
            </div>
            <p className="mt-1 text-xs">
              When you finish, we update your checklist from these answers. Completed reference
              letters and household affidavits are preserved.
            </p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setEditing(false)}>
              Cancel — keep my current answers
            </Button>
          </div>
        )}

        <div className="rounded-lg border bg-card p-5">
          {step === 1 && (
            <StepEligibility a={a} patch={patch} reasons={eligReasons} attempted={stepErrors.length > 0} licenseTrack={licenseTrack} applicationType={applicationType} />
          )}
          {step === 2 && <StepIdentity a={a} patch={patch} directGuard={directGuard} attempted={stepErrors.length > 0} />}
          {step === 3 && <StepHousehold a={a} patch={patch} applicant={applicant} />}
          {step === 4 && (
            <StepDisclosures a={a} patch={patch} aiEnabled={aiEnabled} attempted={stepErrors.length > 0} />
          )}
          {step === 5 && (
            <StepHistory a={a} patch={patch} attempted={stepErrors.length > 0} isRenewal={isRenewal} applicationType={applicationType} licenseTrack={licenseTrack} />
          )}
          {step === 6 && <StepReview a={a} directGuard={directGuard} />}
        </div>
      </div>

      {/* Sticky action bar — sticky (not fixed) so the iOS keyboard shoves it up
          correctly. Names the next step for momentum. The error list docks here as
          a compact pill that stays announced (role=alert) and expands on tap. */}
      <div
        className="sticky bottom-0 z-10 -mx-4 mt-5 border-t border-hairline bg-surface-2 px-4 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
      >
        {stepErrors.length > 0 && (
          <div role="alert" className="mb-2.5 max-h-48 overflow-y-auto rounded-md border border-warn/30 bg-warn/10 text-warn">
            <div className="flex items-center gap-2 p-2.5 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <ShieldAlert className="size-4 shrink-0" />
                {stepErrors.length} {stepErrors.length === 1 ? "thing needs" : "things need"} attention
              </span>
            </div>
            <ul className="list-disc px-2.5 pb-2.5 pl-7 text-sm">
              {stepErrors.map((e) => (
                <li key={e}>{e}{/\(step ([1-5])\)/i.test(e) && <button type="button" className="ml-2 font-semibold underline" onClick={() => { const target = Number(e.match(/\(step ([1-5])\)/i)?.[1]); if (target) { setStep(target); scrollToFirstError() } }}>Go to step</button>}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={back}
            disabled={step === 1 || saving || generating}
            aria-label="Back"
            className="size-[52px] shrink-0 p-0"
          >
            <ArrowLeft className="size-4" />
          </Button>
          {step < 6 ? (
            <Button onClick={next} disabled={saving} className="h-[52px] flex-1">
              {saving ? "Saving…" : (
                <>
                  Next: {intakeSteps[step]?.label} <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          ) : (
            <Button onClick={generate} disabled={generating} className="h-[52px] flex-1">
              <Sparkles className="size-4" />
              {generating ? "Saving…" : directGuard ? "Complete my intake" : "Generate my requirements"}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Post-intake hand-off ────────────────────────────────────────────────────
/**
 * The path fork now comes BEFORE intake, so only Self-Guided applicants reach
 * this completed state — hand them straight to their personalized checklist.
 */
function ChoosePathCta() {
  return (
    <div className="brass-edge rounded-lg border border-brass/40 bg-brass/8 p-5">
      <div className="engraved text-brass">Your next step</div>
      <div className="mt-2 flex items-start gap-3">
        <Compass className="mt-0.5 size-5 shrink-0 text-brass" />
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Your checklist is ready</h2>
          <p className="mt-1 text-sm text-text-mid">
            We&apos;ve built your personalized document set from your answers. Work it top-down — it&apos;s
            ordered worst-first, so the longest-lead items come up early.
          </p>
        </div>
      </div>
      <div className="mt-4">
        <Link
          href="/portal/checklist"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-brass px-4 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brass-bright"
        >
          View your checklist <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  )
}

// ── Step header ───────────────────────────────────────────────────────────────
/**
 * Two presentations of the same six INTAKE_STEPS. On a phone: a compact sticky
 * header that docks under the app bar (STEP n OF 6 · label · 6 progress segments)
 * with an "All steps" sheet and a "Save & exit" out — the six labeled chips
 * wrapped to three ragged rows and ate ~110px before any content. On desktop:
 * the original labeled chip rail, unchanged. The <ol> carries the meaning for a
 * screen reader; the segments are aria-hidden decoration.
 */
type IntakeStep = { n: number; key: string; label: string }

function StepHeader({
  step,
  steps,
  onJump,
  onExit,
  saving,
}: {
  step: number
  steps: readonly IntakeStep[]
  onJump: (n: number) => void
  onExit: () => void
  saving: boolean
}) {
  const [open, setOpen] = useState(false)
  const current = steps[step - 1]

  return (
    <>
      {/* MOBILE — sticky under the app bar (h-14 = 3.5rem + safe area). */}
      <div
        className="sticky z-10 -mx-4 border-b border-hairline bg-surface-2 px-4 py-2.5 sm:hidden"
        style={{ top: "calc(3.5rem + env(safe-area-inset-top))" }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="engraved-sm text-brass">Step {step} of 6</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-haspopup="dialog"
              className="inline-flex items-center gap-1 text-xs text-text-mid hover:text-foreground"
            >
              All steps <ChevronDown className="size-3.5" />
            </button>
            <button type="button" disabled={saving} onClick={onExit} className="inline-flex items-center gap-1 text-xs text-text-low hover:text-text-mid">
              <LogOut className="size-3.5" /> {saving ? "Saving…" : "Save & exit"}
            </button>
          </div>
        </div>
        <div className="mt-0.5 font-display text-[17px] font-semibold tracking-tight">{current?.label}</div>
        <div aria-hidden className="mt-2 flex gap-1">
          {steps.map((s) => (
            <span
              key={s.n}
              className={cn(
                "h-[3px] flex-1 rounded-full",
                s.n < step
                  ? "bg-brass/60"
                  : s.n === step
                    ? "bg-signal shadow-[0_0_6px_var(--signal)]"
                    : "bg-hairline"
              )}
            />
          ))}
        </div>
      </div>

      {/* DESKTOP — the labeled chip rail, unchanged. */}
      <ol className="hidden flex-wrap gap-1.5 text-xs sm:flex" aria-label="Intake progress">
        {steps.map((s) => (
          <li
            key={s.n}
            aria-current={s.n === step ? "step" : undefined}
            className={cn(
              "rounded-md border px-2.5 py-1",
              s.n === step
                ? "border-brass/40 bg-brass/10 text-brass"
                : s.n < step
                  ? "border-ok/30 bg-ok/10 text-ok"
                  : "border-hairline text-text-low"
            )}
          >
            {s.n}. {s.label}
          </li>
        ))}
      </ol>

      {/* All-steps sheet (mobile). Completed steps jump; the wizard validates
          forward, so future steps are listed but not tappable. */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="gap-0 rounded-t-2xl border-hairline bg-surface-1 pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <SheetTitle className="engraved-sm text-left text-text-mid">All steps</SheetTitle>
          </SheetHeader>
          <ol className="px-3 pb-6" aria-label="Intake steps">
            {steps.map((s) => {
              const done = s.n < step
              const cur = s.n === step
              const future = s.n > step
              return (
                <li key={s.n}>
                  <button
                    type="button"
                    disabled={future}
                    aria-current={cur ? "step" : undefined}
                    onClick={() => {
                      if (!future) {
                        onJump(s.n)
                        setOpen(false)
                      }
                    }}
                    className={cn(
                      "flex min-h-[52px] w-full items-center gap-3 rounded-lg px-2 text-left transition-colors",
                      future ? "opacity-50" : "hover:bg-surface-2"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs",
                        done
                          ? "border-ok/40 bg-ok/10 text-ok"
                          : cur
                            ? "border-brass/50 bg-brass/10 text-brass"
                            : "border-hairline text-text-low"
                      )}
                    >
                      {done ? <CheckIcon className="size-3.5" /> : s.n}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{s.label}</span>
                      <span className="block text-[12px] text-text-low">
                        {done ? "Completed — tap to review" : cur ? "You're here" : "Not yet"}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </SheetContent>
      </Sheet>
    </>
  )
}

type StepProps = { a: WizardAnswers; patch: (p: Partial<WizardAnswers>) => void }

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string
  hint?: string
  /**
   * Red asterisk — ONLY for fields the step validators actually block on
   * (eligibilityStepIssues / disclosureStepIssues / historyStepIssues). Marking
   * anything optional as required is worse than no marker at all.
   */
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">
        {label}
        {required && (
          <span aria-hidden className="ml-0.5 text-danger">
            *
          </span>
        )}
      </Label>
      {children}
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

/**
 * a11y + styling flags for a field the validators are currently blocking on.
 * Inputs get red border/ring from their built-in `aria-invalid:` styles; the
 * `data-intake-invalid` marker is what next() scrolls/focuses to.
 */
function invalidAttrs(bad: boolean) {
  return bad ? { "aria-invalid": true as const, "data-intake-invalid": "" } : {}
}

/** Short "why we collect this" note shown under a field. */
function Hint({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] leading-snug text-text-low">{children}</p>
}

const SELECT_CLASS = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm"

/**
 * Native suggestion pop-up of addresses the intake already knows (today: the
 * applicant's legal address). Same-kind only — addresses suggest into address
 * fields, never names or anything else. Attach with `<Input list={id} …>`.
 */
function KnownAddresses({ id, a }: { id: string; a: WizardAnswers }) {
  const home = formatLegalAddress(a)
  if (!home) return null
  return (
    <datalist id={id}>
      <option value={home} />
    </datalist>
  )
}

/** One-click "fill with my home address" — only offered while the target is empty. */
function UseHomeAddress({ a, current, onUse }: { a: WizardAnswers; current?: string; onUse: (v: string) => void }) {
  const home = formatLegalAddress(a)
  if (!home || current?.trim()) return null
  return (
    <button type="button" onClick={() => onUse(home)} className="text-[11px] text-signal underline-offset-2 hover:underline">
      Use my home address
    </button>
  )
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border-input"
      />
      {label}
    </label>
  )
}

function StepEligibility({
  a,
  patch,
  reasons,
  attempted,
  licenseTrack,
  applicationType,
}: StepProps & { reasons: string[] | null; attempted: boolean; licenseTrack: string | null; applicationType: ApplicationType | null }) {
  // Red exactly when (and only when) eligibilityStepIssues blocks on it.
  const dobBad = attempted && (!a.dob || ageFromDob(a.dob) < 21)
  const residenceBad = attempted && !a.residence
  const intentBad = attempted && a.residence === "non_resident" && !a.nycCarryIntent
  // A sponsored armed-guard case's track is DERIVED (from the sponsorship + residence),
  // not chosen here. Never label it "Concealed carry", and never show a carry/premises
  // picker that could silently re-track it (P1.2).
  const isGuardTrack =
    licenseTrack === "carry_guard" ||
    licenseTrack === "special_carry_guard" ||
    licenseTrack === "sponsored_unresolved"
  const selectedType = applicationType ?? applicationTypeFromLegacy(a)
  const fixedResidence = selectedType
    ? selectedType === "special_carry" || selectedType === "special_carry_guard"
      ? "non_resident"
      : "nyc"
    : null
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Eligibility pre-screen</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date of birth" required hint="Type your birth year — no scrolling back through decades.">
          <DateOfBirthField value={a.dob ?? ""} onChange={(dob) => patch({ dob })} invalid={dobBad} />
        </Field>
        <Field label="Residence" required>
          {fixedResidence ? (
            <div className={cn(SELECT_CLASS, "flex items-center bg-surface-2/40 text-text-mid")}>
              {fixedResidence === "non_resident"
                ? "Outside NYC with a NY county carry licence"
                : "New York City resident"}
            </div>
          ) : (
          <select
            aria-label="Residence"
            value={a.residence ?? ""}
            onChange={(e) => {
              const residence = e.target.value as WizardAnswers["residence"]
              patch({
                residence,
                ...(residence === "non_resident" ? { licenseType: "carry" as const } : { nycCarryIntent: undefined }),
              })
            }}
            className={cn(SELECT_CLASS, residenceBad && "border-danger ring-2 ring-danger/30")}
            {...invalidAttrs(residenceBad)}
          >
            <option value="">Select…</option>
            <option value="nyc">NYC resident / place of business</option>
            <option value="non_resident">{isGuardTrack ? "Outside New York City" : "Outside NYC with a NY county carry licence (Special Carry)"}</option>
          </select>
          )}
        </Field>
      </div>
      {isGuardTrack ? (
        <Field
          label="License type"
          hint={licenseTrack === "sponsored_unresolved"
            ? "Your team will confirm the correct guard category and any required employer sponsorship."
            : "The guard category is based on your case and sponsorship; you don't choose it here."}
        >
          <div className={cn(SELECT_CLASS, "flex items-center bg-surface-2/40 text-text-mid")}>
            {licenseTrack === "sponsored_unresolved" ? "Armed guard — category pending" : licenseTrack === "special_carry_guard" ? "Special Carry Guard" : "Carry Guard"}
          </div>
        </Field>
      ) : selectedType ? (
        <Field
          label="License type"
          hint="You selected this before intake so the checklist and questions stay on one legal path."
        >
          <div className={cn(SELECT_CLASS, "flex items-center justify-between bg-surface-2/40 text-text-mid")}>
            <span>{APPLICATION_TYPE_LABELS[selectedType]}</span>
            <Link href="/portal/license-path" className="text-xs text-brass underline underline-offset-4">Change</Link>
          </div>
        </Field>
      ) : (
        <Field
          label="License type"
          hint="Carry lets you carry concealed; a premises-business license keeps the firearm at your business. This changes your document set — premises needs 2 references and no range training; carry needs 4 references and the 16+2-hour course."
        >
          <select
            aria-label="License type"
            value={a.licenseType ?? "carry"}
            onChange={(e) => patch({ licenseType: e.target.value as WizardAnswers["licenseType"] })}
            className={SELECT_CLASS}
          >
            <option value="carry">Concealed carry</option>
            <option value="premises">Premises — business</option>
          </select>
        </Field>
      )}
      {isGuardTrack && (
        <div className="space-y-4 rounded-md border border-hairline p-4">
          <div>
            <h3 className="font-semibold">Armed guard work</h3>
            <p className="mt-1 text-sm text-text-mid">Tell us what you know. Our team will review these answers; entering an employer does not grant them access to your account.</p>
          </div>
          <Field label="Security company or employer name">
            <Input value={a.guardEmployerName ?? ""} onChange={(e) => patch({ guardEmployerName: e.target.value })} placeholder="Company name, if known" />
          </Field>
          <details className="rounded-md border border-hairline bg-surface-2/30 p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Why do you need my employer&apos;s information?</summary>
            <p className="mt-2 text-text-mid">The NYPD says Carry Guard applications require paperwork from the company&apos;s gun custodian. A contact helps our team coordinate that paperwork with your permission. Your employer does not gain access to your account.</p>
          </details>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employer contact name" hint="A gun custodian or another authorized representative, if known.">
              <Input aria-label="Employer contact name" autoComplete="off" value={a.guardContactName ?? ""} onChange={(e) => patch({ guardContactName: e.target.value })} placeholder="Full name" />
            </Field>
            <Field label="Contact's role">
              <Input aria-label="Employer contact role" autoComplete="off" value={a.guardContactRole ?? ""} onChange={(e) => patch({ guardContactRole: e.target.value })} placeholder="For example, gun custodian" />
            </Field>
            <Field label="Employer contact email">
              <Input aria-label="Employer contact email" type="email" autoComplete="off" value={a.guardContactEmail ?? ""} onChange={(e) => patch({ guardContactEmail: e.target.value })} placeholder="Email, if known" />
            </Field>
            <Field label="Employer contact phone">
              <Input aria-label="Employer contact phone" type="tel" autoComplete="off" value={a.guardContactPhone ?? ""} onChange={(e) => patch({ guardContactPhone: e.target.value })} placeholder="Phone, if known" />
            </Field>
          </div>
          <details className="rounded-md border border-hairline bg-surface-2/30 p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Who is the gun custodian?</summary>
            <p className="mt-2 text-text-mid">NYPD&apos;s Carry Guard application asks for the employer&apos;s designated gun custodian and their license number. This person may be different from your employer contact or the person who would safeguard a firearm if you were incapacitated. Ask your employer if you don&apos;t know; our team will verify the details.</p>
          </details>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company gun custodian's name" hint="If known; your employer can provide this later.">
              <Input aria-label="Company gun custodian's name" autoComplete="off" value={a.guardCustodianName ?? ""} onChange={(e) => patch({ guardCustodianName: e.target.value })} />
            </Field>
            <Field label="Gun custodian's license number" hint="If known; our team will verify it with you.">
              <Input aria-label="Gun custodian's license number" autoComplete="off" value={a.guardCustodianLicenseNumber ?? ""} onChange={(e) => patch({ guardCustodianLicenseNumber: e.target.value })} />
            </Field>
          </div>
          <Field label="May our team contact this person about employer paperwork?" hint="This does not grant access to your account or authorize sharing your private application. You can leave it unanswered and discuss it with our team.">
            <select aria-label="Permission to contact employer" className={SELECT_CLASS} value={a.guardContactPermission ?? ""} onChange={(e) => patch({ guardContactPermission: (e.target.value || undefined) as WizardAnswers["guardContactPermission"] })}>
              <option value="">Select, if known</option><option value="yes">Yes</option><option value="no">No</option><option value="unsure">I want to discuss this first</option>
            </select>
          </Field>
          <Field label="Has your employer agreed to support your application?">
            <select aria-label="Employer support" className={SELECT_CLASS} value={a.guardEmployerSupport ?? ""} onChange={(e) => patch({ guardEmployerSupport: (e.target.value || undefined) as WizardAnswers["guardEmployerSupport"] })}>
              <option value="">Select…</option><option value="yes">Yes</option><option value="no">No</option><option value="unsure">Not sure</option>
            </select>
          </Field>
          <Field label="Will your assignment be in New York City?">
            <select aria-label="NYC assignment" className={SELECT_CLASS} value={a.nycAssignment === undefined ? "" : a.nycAssignment ? "yes" : "no"} onChange={(e) => patch({ nycAssignment: e.target.value === "" ? undefined : e.target.value === "yes" })}>
              <option value="">Not sure / not yet known</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </Field>
          {a.residence === "non_resident" && <Field label="Do you hold a pistol license from your home county?">
            <select aria-label="Home county pistol license" className={SELECT_CLASS} value={a.homeCountyPistolLicense ?? ""} onChange={(e) => patch({ homeCountyPistolLicense: (e.target.value || undefined) as WizardAnswers["homeCountyPistolLicense"] })}>
              <option value="">Select…</option><option value="yes">Yes</option><option value="no">No</option><option value="unsure">Not sure</option>
            </select>
          </Field>}
          <Field label="Do you hold any other pistol license or permit?">
            <select aria-label="Other pistol license" className={SELECT_CLASS} value={a.otherPistolLicense === undefined ? "" : a.otherPistolLicense ? "yes" : "no"} onChange={(e) => patch({ otherPistolLicense: e.target.value === "" ? undefined : e.target.value === "yes" })}>
              <option value="">Not sure / not answered</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </Field>
        </div>
      )}
      {a.residence === "non_resident" && !isGuardTrack && (
        <Field
          label="Where do you intend to carry in New York City?"
          hint="This decides your licence category — it is set by how you'll carry, not by who introduced you to us."
          required
        >
          <select
            aria-label="Intended use in NYC"
            value={a.nycCarryIntent ?? ""}
            onChange={(e) => patch({ nycCarryIntent: (e.target.value || undefined) as WizardAnswers["nycCarryIntent"] })}
            className={cn(SELECT_CLASS, intentBad && "border-danger ring-2 ring-danger/30")}
            {...invalidAttrs(intentBad)}
          >
            <option value="">Select…</option>
            <option value="personal">For my own personal protection — Special Carry</option>
            <option value="armed_assignment">While working an armed security assignment — Special Carry Guard</option>
          </select>
          {a.nycCarryIntent === "personal" && (
            <div className="mt-2 flex gap-2 rounded-md border-2 border-warn/50 bg-warn/10 p-3 text-sm text-text-hi">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warn" />
              <p>
                <span className="font-semibold">A personal Special Carry licence does not authorise carrying while working an armed security assignment.</span>{" "}
                That requires a separate <span className="font-medium">Special Carry Guard</span> licence, plus NY armed-guard registration and training. If you&apos;ll be armed on the job, choose the armed-assignment option above.
              </p>
            </div>
          )}
          {a.nycCarryIntent === "armed_assignment" && (
            <p className="mt-2 text-xs text-text-mid">
              An armed-assignment licence needs your employer&apos;s sponsorship and your qualifying employment. We&apos;ll connect you with the sponsored Special Carry Guard flow.
            </p>
          )}
        </Field>
      )}
      <div className="space-y-2 rounded-md border border-hairline p-3">
        <p className="text-xs text-text-low">Check any that apply (these route to attorney review):</p>
        <Check label="Felony or serious-offense conviction" checked={!!a.prohibitorFelony} onChange={(v) => patch({ prohibitorFelony: v })} />
        <Check label="Disqualifying mental-health adjudication" checked={!!a.prohibitorMentalHealth} onChange={(v) => patch({ prohibitorMentalHealth: v })} />
        <Check label="Active order of protection against me" checked={!!a.prohibitorActiveOop} onChange={(v) => patch({ prohibitorActiveOop: v })} />
        <Check label="Current unlawful drug use" checked={!!a.prohibitorUnlawfulDrug} onChange={(v) => patch({ prohibitorUnlawfulDrug: v })} />
      </div>
      {reasons && reasons.length > 0 && (
        <div className="rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="size-4" /> This needs attorney review before continuing:
          </div>
          <ul className="mt-1 list-disc pl-6">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function StepIdentity({ a, patch, directGuard, attempted }: StepProps & { directGuard: boolean; attempted: boolean }) {
  const numPatch = (key: "heightInches" | "weightLbs") => (raw: string) => {
    const n = parseInt(raw, 10)
    patch({ [key]: Number.isFinite(n) ? n : undefined } as Partial<WizardAnswers>)
  }
  const isBusiness = a.licenseType === "premises"
  const isSpecialCarry = a.residence === "non_resident"
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Identity &amp; residence</h2>
      <p className="text-sm text-muted-foreground">
        This is exactly what the NYPD application (PD 643-041, Section A) asks for. Filling it here
        means we can hand you a copy-and-paste worksheet later instead of a blank form.
      </p>

      {/* Name */}
      {directGuard && <Field label="Full name as shown on your ID" required hint="Our team will verify it against your identification.">
        <Input aria-label="Full name as shown on your ID" autoComplete="name" maxLength={200} value={a.guardFullName ?? ""} onChange={(e) => patch({ guardFullName: e.target.value })} {...invalidAttrs(attempted && !a.guardFullName?.trim())} />
      </Field>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Middle initial">
          <Input maxLength={4} value={a.middleInitial ?? ""} onChange={(e) => patch({ middleInitial: e.target.value })} />
        </Field>
        <Field label="Maiden name / alias" hint="Any other name you've used (form field 1 & Q28).">
          <Input value={a.aliasName ?? ""} placeholder="If any" onChange={(e) => patch({ aliasName: e.target.value })} />
        </Field>
      </div>

      {/* Legal address */}
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="sm:col-span-4">
          <Field label="Legal address — street">
            <Input value={a.legalStreet ?? ""} placeholder="123 Main St" onChange={(e) => patch({ legalStreet: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Apt. #">
            <Input value={a.legalApt ?? ""} onChange={(e) => patch({ legalApt: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="City / town">
            <Input value={a.legalCity ?? ""} onChange={(e) => patch({ legalCity: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="State">
            <Input aria-label="State" value={a.legalState ?? (directGuard ? "" : "NY")} placeholder={directGuard ? "Enter your state" : undefined} onChange={(e) => patch({ legalState: e.target.value })} {...invalidAttrs(directGuard && attempted && a.residence === "non_resident" && !a.legalState?.trim())} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="ZIP code">
            <Input inputMode="numeric" value={a.legalZip ?? ""} onChange={(e) => patch({ legalZip: e.target.value })} />
          </Field>
        </div>
      </div>

      {/* Citizenship. (The old "Photo ID type" / "Proof of residence method"
          questions only described documents uploaded later in the checklist —
          they added friction with no application value, so they're gone. The
          keys stay in WizardAnswers/zod for in-progress sessions.) */}
      <Field label="Citizenship status">
        <select
          aria-label="Citizenship status"
          value={a.citizenship ?? ""}
          onChange={(e) => patch({ citizenship: e.target.value as WizardAnswers["citizenship"] })}
          className={SELECT_CLASS}
        >
          <option value="">Select…</option>
          <option value="citizen">U.S. citizen</option>
          <option value="lpr">Lawful permanent resident</option>
        </select>
      </Field>
      {a.citizenship === "lpr" && (
        <>
          <Check label="Fewer than 7 years of U.S. residence (adds Certificate of Good Conduct)" checked={!!a.lprUnder7yr} onChange={(v) => patch({ lprUnder7yr: v })} />
          <Field label="Alien Registration Number" hint="From your Alien Registration Card (form field 3).">
            <Input value={a.alienRegistrationNumber ?? ""} onChange={(e) => patch({ alienRegistrationNumber: e.target.value })} />
          </Field>
        </>
      )}
      {/* Birth + physical description (form field 4) */}
      <Field label="Place of birth" hint="City, State, Country (form field 4).">
        <Input value={a.placeOfBirth ?? ""} placeholder="Brooklyn, NY, USA" onChange={(e) => patch({ placeOfBirth: e.target.value })} />
      </Field>
      <Field label="Height">
        <HeightField value={a.heightInches} onChange={(inches) => patch({ heightInches: inches })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Weight (lb)">
          <Input type="number" inputMode="numeric" value={a.weightLbs ?? ""} onChange={(e) => numPatch("weightLbs")(e.target.value)} />
        </Field>
        <Field label="Sex">
          <select
            aria-label="Sex"
            value={a.sex ?? ""}
            onChange={(e) => patch({ sex: e.target.value })}
            className={SELECT_CLASS}
          >
            <option value="">Select…</option>
            {/* A legacy free-text value stays selectable so it isn't silently dropped. */}
            {a.sex && !["Male", "Female", "X"].includes(a.sex) && <option value={a.sex}>{a.sex}</option>}
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="X">X</option>
          </select>
        </Field>
        <Field label="Hair">
          <Input value={a.hairColor ?? ""} onChange={(e) => patch({ hairColor: e.target.value })} />
        </Field>
        <Field label="Eyes">
          <Input value={a.eyeColor ?? ""} onChange={(e) => patch({ eyeColor: e.target.value })} />
        </Field>
      </div>

      {/* Business — only when the licence is for a business/premises */}
      {isBusiness && (
        <div className="space-y-3 rounded-md border border-hairline p-3">
          <p className="text-xs text-text-low">Employment / business the license is for (form fields 5–7):</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name">
              <Input value={a.businessName ?? ""} onChange={(e) => patch({ businessName: e.target.value })} />
            </Field>
            <Field label="Type of business">
              <Input value={a.businessType ?? ""} onChange={(e) => patch({ businessType: e.target.value })} />
            </Field>
          </div>
          <Field label="Business address">
            <Input value={a.businessStreet ?? ""} placeholder="Street, City, State, Zip" onChange={(e) => patch({ businessStreet: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business phone (day)">
              <Input value={a.businessPhone ?? ""} onChange={(e) => patch({ businessPhone: e.target.value })} />
            </Field>
            <Field label="Occupation">
              <Input value={a.occupation ?? ""} placeholder="Owner / Employee / Gun Custodian" onChange={(e) => patch({ occupation: e.target.value })} />
            </Field>
          </div>
        </div>
      )}

      {/* Out-of-city license — special carry only (form field 9) */}
      {isSpecialCarry && (
        <div className="space-y-3 rounded-md border border-hairline p-3">
          <p className="text-xs text-text-low">Out-of-city license validation (Special Carry — form field 9):</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Basic license number">
              <Input value={a.outOfCityLicenseNumber ?? ""} onChange={(e) => patch({ outOfCityLicenseNumber: e.target.value })} />
            </Field>
            <Field label="Issued by">
              <Input value={a.outOfCityIssuedBy ?? ""} onChange={(e) => patch({ outOfCityIssuedBy: e.target.value })} />
            </Field>
            <Field label="County">
              <CountyInput value={a.outOfCityCounty ?? ""} onChange={(v) => patch({ outOfCityCounty: v })} />
            </Field>
            <Field label="Date issued">
              <Input type="date" value={a.outOfCityIssuedOn ?? ""} onChange={(e) => patch({ outOfCityIssuedOn: e.target.value })} />
            </Field>
            <Field label="Expiration date">
              <Input type="date" value={a.outOfCityExpiresOn ?? ""} onChange={(e) => patch({ outOfCityExpiresOn: e.target.value })} />
            </Field>
          </div>
        </div>
      )}
    </div>
  )
}

function StepHousehold({ a, patch, applicant }: StepProps & { applicant: ApplicantIdentity }) {
  const cohabs = a.cohabitants ?? []
  const conflicts = safeguardSelfConflicts(a, applicant)
  const nameConflict = conflicts.includes("name")
  const phoneConflict = conflicts.includes("phone")
  const safeguardStarted = [a.safeguardName, a.safeguardAddress, a.safeguardRelation, a.safeguardPhone]
    .some((value) => typeof value === "string" && value.trim() !== "")
  const residencyMissing = safeguardStarted && !isNewYorkState(a.safeguardState)
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Household &amp; safeguard</h2>
      <p className="text-sm text-muted-foreground">
        List every adult (18+) who lives with you. Each needs a notarized
        cohabitant affidavit. Leave empty if you live alone.
      </p>
      <div className="space-y-2">
        {cohabs.map((c, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-hairline bg-surface-2/30 p-3 sm:grid-cols-2">
            <Input
              aria-label={`Household member ${i + 1} full name`}
              placeholder="Full name"
              value={c.name}
              onChange={(e) => {
                const copy = [...cohabs]
                copy[i] = { ...copy[i], name: e.target.value }
                patch({ cohabitants: copy })
              }}
            />
            <Input
              aria-label={`Household member ${i + 1} relationship`}
              placeholder="Relationship"
              value={c.relationship ?? ""}
              onChange={(e) => {
                const copy = [...cohabs]
                copy[i] = { ...copy[i], relationship: e.target.value }
                patch({ cohabitants: copy })
              }}
            />
            <Input
              className="sm:col-span-2"
              type="email"
              aria-label={`Household member ${i + 1} email`}
              placeholder="Email — we'll send their secure affidavit link"
              value={c.email ?? ""}
              onChange={(e) => {
                const copy = [...cohabs]
                copy[i] = { ...copy[i], email: e.target.value }
                patch({ cohabitants: copy })
              }}
            />
            <div className="flex justify-end sm:col-span-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => patch({ cohabitants: cohabs.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" /> Remove
              </Button>
            </div>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => patch({ cohabitants: [...cohabs, { name: "" }] })}>
          <Plus className="size-4" /> Add cohabitant
        </Button>
      </div>
      <Field
        label="How and where will the handgun be safeguarded when not in use?"
        hint="Form Q30 — the storage method and location. Must be within N.Y. State. Drives your safe-storage evidence (SAF-01)."
      >
        <Textarea
          rows={2}
          placeholder="e.g. In a locked steel gun safe bolted to the bedroom closet floor at my home address."
          value={a.safeguardMethod ?? ""}
          onChange={(e) => patch({ safeguardMethod: e.target.value })}
        />
      </Field>

      <div className="space-y-3 rounded-md border border-hairline p-3">
        <p className="text-xs font-medium text-foreground">Who will safeguard your handgun (form Q31)</p>
        <p className="rounded-md border border-hairline bg-surface-2/40 p-2.5 text-[12px] leading-relaxed text-text-mid">
          {SAFEGUARD_NOT_YOU_NOTE}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <Input
              placeholder="Full name"
              value={a.safeguardName ?? ""}
              onChange={(e) => patch({ safeguardName: e.target.value })}
              aria-invalid={nameConflict || undefined}
              data-intake-invalid={nameConflict || undefined}
              className={nameConflict ? "border-danger/60 focus-visible:ring-danger/30" : undefined}
            />
            {nameConflict && (
              <p className="mt-1 flex items-start gap-1 text-[11px] text-danger">
                <ShieldAlert className="mt-0.5 size-3 shrink-0" /> <span>{selfDesignationMessage("name")}</span>
              </p>
            )}
          </Field>
          <Field label="Relationship to you">
            <Input value={a.safeguardRelation ?? ""} placeholder="Spouse, sibling…" onChange={(e) => patch({ safeguardRelation: e.target.value })} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field label="Address">
            <Input
              list="known-addresses"
              value={a.safeguardAddress ?? ""}
              placeholder="Street, City, ZIP"
              onChange={(e) => patch({ safeguardAddress: e.target.value })}
            />
            {isNewYorkState(a.legalState) && (
              <UseHomeAddress
                a={a}
                current={a.safeguardAddress}
                onUse={(v) => patch({ safeguardAddress: v, safeguardState: "NY" })}
              />
            )}
          </Field>
          <Field label="State" required hint="NYPD requires this person to reside in New York State.">
            <select
              value={a.safeguardState ?? ""}
              onChange={(e) => patch({ safeguardState: e.target.value === "NY" ? "NY" : undefined })}
              className={cn(SELECT_CLASS, residencyMissing && "border-danger/60 focus-visible:ring-danger/30")}
              aria-invalid={residencyMissing || undefined}
              data-intake-invalid={residencyMissing || undefined}
            >
              <option value="">Select…</option>
              <option value="NY">New York (NY)</option>
            </select>
            {residencyMissing && <p className="mt-1 text-[11px] text-danger">{SAFEGUARD_NY_RESIDENCY_ERROR}</p>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telephone">
            <Input
              value={a.safeguardPhone ?? ""}
              onChange={(e) => patch({ safeguardPhone: e.target.value })}
              aria-invalid={phoneConflict || undefined}
              data-intake-invalid={phoneConflict || undefined}
              className={phoneConflict ? "border-danger/60 focus-visible:ring-danger/30" : undefined}
            />
            {phoneConflict && (
              <p className="mt-1 flex items-start gap-1 text-[11px] text-danger">
                <ShieldAlert className="mt-0.5 size-3 shrink-0" /> <span>{selfDesignationMessage("phone")}</span>
              </p>
            )}
          </Field>
        </div>
      </div>
      <KnownAddresses id="known-addresses" a={a} />
    </div>
  )
}

function StepDisclosures({
  a,
  patch,
  aiEnabled,
  attempted,
}: StepProps & { aiEnabled?: boolean; attempted: boolean }) {
  const arrests = a.arrests ?? []
  // Don't pre-seed every question as "No" — an unanswered question shows neither
  // button selected, so the applicant makes a conscious Yes/No choice instead of
  // inheriting an answer (and there's no checkbox to mistake for "I agree").
  const q: QuestionAnswer[] = a.questionnaireVersion === "nypd_portal_v1" ? a.questionnaire ?? [] : []
  const visibleQuestions = applicablePortalDisclosures(a)
  const answeredNos = new Set(q.filter((x) => typeof x.yes === "boolean").map((x) => x.no))
  const answeredCount = visibleQuestions.filter((i) => answeredNos.has(i.no)).length
  return (
    <div className="space-y-5">
      {/* Candor callout — the intro is doing legal work, so give it the weight. */}
      <div className="brass-edge rounded-lg border border-brass/40 bg-brass/8 p-4">
        <div className="flex items-center gap-2 text-brass">
          <ShieldAlert className="size-5 shrink-0" />
          <h2 className="font-display text-base font-semibold">Tell us everything</h2>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-text-mid">
          Disclose{" "}<b>every</b>{" "}matter — even sealed or dismissed. An item we didn&apos;t disclose
          that turns up in the background check is far more damaging than the event itself.
        </p>
      </div>

      {/* Arrests & summonses — real labels above every field, not placeholder-only. */}
      <section>
        <SectionHeader label="Arrests & summonses" count={arrests.length ? String(arrests.length) : undefined} />
        <div className="space-y-3">
          {arrests.map((ar: ArrestEntry, i) => (
            <div key={i} className="card-soft p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Matter {i + 1}</span>
                <Button variant="ghost" size="sm" className="h-8 text-text-mid" onClick={() => patch({ arrests: arrests.filter((_, j) => j !== i) })}>
                  <Trash2 className="size-4" /> Remove
                </Button>
              </div>
              <div className="mt-3 space-y-3 sm:grid sm:grid-cols-3 sm:gap-3 sm:space-y-0">
                <Field label="Date it happened">
                  <Input type="date" value={ar.occurredOn ?? ""} onChange={(e) => upd(i, { occurredOn: e.target.value })} />
                </Field>
                {/* Court + disposition are what disclosureStepIssues blocks on. */}
                <Field label="Court or jurisdiction" required>
                  <Input
                    placeholder="e.g. Kings County"
                    value={ar.jurisdiction ?? ""}
                    onChange={(e) => upd(i, { jurisdiction: e.target.value })}
                    {...invalidAttrs(attempted && !ar.jurisdiction?.trim())}
                  />
                </Field>
                <Field label="How it ended" required>
                  <Input
                    placeholder="e.g. dismissed, ACD"
                    value={ar.disposition ?? ""}
                    onChange={(e) => upd(i, { disposition: e.target.value })}
                    {...invalidAttrs(attempted && !ar.disposition?.trim())}
                  />
                </Field>
              </div>
              <div className="mt-3 space-y-1.5">
                <Label className="text-xs">What happened, in your words</Label>
                <Textarea rows={2} placeholder="You can finish this at the review step." value={ar.narrative ?? ""} onChange={(e) => upd(i, { narrative: e.target.value })} />
              </div>
              {aiEnabled && (
                <div className="mt-2">
                  <DisclosureAssistant arrest={ar} onDraft={(draft) => upd(i, { narrative: draft })} />
                </div>
              )}
            </div>
          ))}
          {arrests.length === 0 ? (
            <button
              type="button"
              onClick={() => patch({ arrests: [{}] })}
              className="flex min-h-[58px] w-full flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-hairline-strong px-3 text-sm text-text-mid transition-colors hover:text-foreground"
            >
              <span className="flex items-center gap-1.5"><Plus className="size-4" /> Add arrest / summons</span>
              <span className="text-[11px] text-text-low">Most people have none. If you do, sealed and dismissed matters count.</span>
            </button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => patch({ arrests: [...arrests, {}] })}>
              <Plus className="size-4" /> Add another matter
            </Button>
          )}
        </div>
      </section>

      {/* The live NYPD online-portal questions — not the retired paper Q10–28 set. */}
      <section>
        <SectionHeader label={`NYPD disclosures · Q${PORTAL_DISCLOSURE_RANGE}`} count={`${answeredCount} / ${visibleQuestions.length}`} />
        <div className="mb-3 rounded-md border border-hairline bg-surface-2 p-2.5">
          <div className="text-[12px] text-text-mid">{answeredCount} of {visibleQuestions.length} applicable questions answered</div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-brass transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${visibleQuestions.length ? (answeredCount / visibleQuestions.length) * 100 : 100}%` }}
            />
          </div>
        </div>
        <div className="space-y-3">
          {visibleQuestions.map((item) => {
            const cur = q.find((x) => x.no === item.no)
            const isYes = cur?.yes === true
            const isNo = cur?.yes === false
            const answered = isYes || isNo
            // Split the verbatim PD 643-041 wording into the question and its
            // parenthetical instruction — same words, the instruction just quieted.
            const m = /^(.*?)(\(.*\))\s*$/.exec(item.text)
            const main = m ? m[1].trim() : item.text
            const paren = m ? m[2] : ""
            return (
              <div
                key={item.no}
                role="radiogroup"
                aria-label={`Q${item.no}: ${item.text}`}
                data-intake-invalid={attempted && !answered ? "" : undefined}
                tabIndex={attempted && !answered ? -1 : undefined}
                className={cn(
                  "card-soft p-3.5 transition-colors",
                  // Both answers read as ANSWERED — Yes in brass (the accent), No in a
                  // neutral filled state. Never dim "No": a factual "No" is a complete
                  // answer, and dimming it reads as "not done yet" (finding 4). Disclosing
                  // is correct, so neither answer is styled as a bad outcome.
                  isYes && "border-l-[3px] border-l-brass bg-brass/[0.04] glow-neutral",
                  isNo && "border-l-[3px] border-l-hairline-strong bg-surface-2/40",
                  !answered && "ring-1 ring-signal/25"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex h-[22px] min-w-[30px] items-center justify-center rounded-md border font-mono text-[10.5px]",
                      isYes ? "border-brass/25 bg-brass/10 text-brass" : isNo ? "border-hairline-strong bg-surface-3 text-text-mid" : "border-hairline text-text-low"
                    )}
                  >
                    Q{item.no}
                  </span>
                  <p className="text-[14.5px] leading-[1.52] [text-wrap:pretty]">
                    {main} {paren && <span className="text-[13px] text-text-low">{paren}</span>}
                  </p>
                </div>
                {item.note && (
                  <p className="mt-2 rounded-md border border-warn/25 bg-warn/[0.06] p-2 text-[11px] leading-relaxed text-text-mid">
                    {item.note}
                  </p>
                )}

                {/* Full-width segmented control — a 50/50 grid, each half IS the
                    target. No leftover track to the right of "No". */}
                <div
                  className={cn(
                    "relative mt-3 grid grid-cols-2 overflow-hidden rounded-[11px] border",
                    answered ? "border-hairline-strong bg-surface-3" : "border-dashed border-signal/30 bg-surface-3"
                  )}
                >
                  {answered && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-y-[3px] w-[calc(50%-6px)] rounded-lg transition-[left] duration-200 ease-out motion-reduce:transition-none",
                        // No gets a solid neutral chip (bordered) — equally clearly "selected", never faint.
                        isYes ? "left-[3px] bg-brass" : "left-[calc(50%+3px)] bg-surface-1 ring-1 ring-hairline-strong"
                      )}
                    />
                  )}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isYes}
                    onClick={() => setQ(item.no, true)}
                    className={cn(
                      "relative z-10 flex h-12 items-center justify-center text-sm font-semibold transition-colors",
                      isYes ? "text-brand-foreground" : "text-text-mid"
                    )}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isNo}
                    onClick={() => setQ(item.no, false)}
                    className={cn(
                      "relative z-10 flex h-12 items-center justify-center border-l border-hairline text-sm font-semibold transition-colors",
                      isNo ? "text-text-hi" : "text-text-mid"
                    )}
                  >
                    No
                  </button>
                </div>

                {/* The answer has a visible consequence in the moment. */}
                {isYes && !item.conditionalOnYesOf && (
                  <div aria-live="polite" className="mt-3 border-t border-dashed border-hairline pt-3">
                    <label htmlFor={`q-narr-${item.no}`} className="engraved-sm text-warn">
                      Your explanation · required before filing
                    </label>
                    <Textarea
                      id={`q-narr-${item.no}`}
                      rows={2}
                      className="mt-1.5"
                      placeholder={item.explainHelp ?? "What happened, when, and how it resolved."}
                      value={cur?.narrative ?? ""}
                      onChange={(e) => setQNarrative(item.no, e.target.value)}
                      {...invalidAttrs(attempted && !cur?.narrative?.trim())}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )

  function upd(i: number, p: Partial<ArrestEntry>) {
    const copy = [...arrests]
    copy[i] = { ...copy[i], ...p }
    patch({ arrests: copy })
  }

  function setQ(no: number, yes: boolean) {
    const cur = q.find((x) => x.no === no)
    const others = q.filter((x) => x.no !== no && !(no === 5 && !yes && x.no === 6))
    patch({ questionnaireVersion: "nypd_portal_v1", questionnaire: [...others, { no, yes, narrative: yes ? cur?.narrative : undefined }] })
  }

  /** Persist the explanation to the SAME place the review step reads. */
  function setQNarrative(no: number, narrative: string) {
    const cur = q.find((x) => x.no === no)
    const others = q.filter((x) => x.no !== no)
    patch({ questionnaireVersion: "nypd_portal_v1", questionnaire: [...others, { no, yes: cur?.yes ?? true, narrative }] })
  }
}

/**
 * From/To month range with a "Present" affordance. `type="month"` makes the
 * browser emit only valid YYYY-MM (matching the schema regex), so the old
 * free-text "2021"/"present" values that failed validation can't be entered.
 * Convention: an empty `to` means "present" (checkbox reflects and sets that).
 */
function HistoryDates({
  fromMonth,
  toMonth,
  onFrom,
  onTo,
}: {
  fromMonth?: string
  toMonth?: string
  onFrom: (v: string) => void
  onTo: (v: string) => void
}) {
  const present = !toMonth
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <div className="space-y-1">
        <Label className="text-[11px] text-text-low">From</Label>
        <Input type="month" className="w-[9rem]" value={fromMonth ?? ""} onChange={(e) => onFrom(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label className="text-[11px] text-text-low">To</Label>
        <Input
          type="month"
          className="w-[9rem]"
          value={toMonth ?? ""}
          disabled={present}
          onChange={(e) => onTo(e.target.value)}
        />
      </div>
      <label className="flex items-center gap-1.5 pb-2.5 text-xs text-text-mid">
        <input
          type="checkbox"
          checked={present}
          onChange={(e) => onTo(e.target.checked ? "" : new Date().toISOString().slice(0, 7))}
          className="size-4 rounded border-input"
        />
        Present
      </label>
    </div>
  )
}

function StepHistory({
  a,
  patch,
  attempted,
  isRenewal,
  applicationType,
  licenseTrack,
}: StepProps & { attempted: boolean; isRenewal: boolean; applicationType: ApplicationType | null; licenseTrack: string | null }) {
  const refs = a.references ?? []
  // Track-aware, same source as historyStepIssues: 4 carry / 2 premises / 0 renewal.
  const selectedType = applicationType ?? applicationTypeFromLegacy(a)
  const premisesApplication = isPremisesApplication(selectedType)
  const guardTrack = licenseTrack === "carry_guard" || licenseTrack === "special_carry_guard" || licenseTrack === "sponsored_unresolved"
  const unresolvedGuard = licenseTrack === "sponsored_unresolved"
  const refsNeeded = requiredReferences(a, { isRenewal, applicationType: selectedType,
    licenseTrack: guardTrack ? licenseTrack as "carry_guard" | "special_carry_guard" | "sponsored_unresolved" : undefined })
  const social: SocialAccount[] = a.socialAccounts ?? []
  const resHist = a.residenceHistory ?? []
  const empHist = a.employmentHistory ?? []
  // Default the training status from the older free-text fields if present.
  const trainingStatus = a.trainingStatus ?? (a.trainingInstructor || a.trainingDate ? "completed" : undefined)
  const completed = trainingStatus === "completed"

  function updSocial(i: number, p: Partial<SocialAccount>) {
    const copy = [...social]
    // The first row is rendered synthetically when the stored array is empty.
    // Seed both controlled fields before applying the edit so an initial platform
    // selection never creates `{ platform }` with an undefined handle.
    const current = copy[i]
    copy[i] = { ...(current ?? { platform: "", handle: "" }), ...p }
    patch({ socialAccounts: copy })
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">{premisesApplication ? "History & references" : "Carry-specific & history"}</h2>

      {/* Five-year residence + employment history (form Q29) */}
      <div className="space-y-2">
        <Label className="text-xs">Places of residence — past 5 years</Label>
        <Hint>
          The application (Q29) requires every address you&apos;ve lived at in the last five years, with
          dates. List them newest first; include state, county, zip and apartment.
        </Hint>
        {resHist.map((h, i) => (
          <div key={i} className="space-y-2 rounded-md border border-hairline p-3">
            <div className="flex items-start justify-between gap-2">
              <HistoryDates
                fromMonth={h.fromMonth}
                toMonth={h.toMonth}
                onFrom={(v) => { const c = [...resHist]; c[i] = { ...c[i], fromMonth: v }; patch({ residenceHistory: c }) }}
                onTo={(v) => patch({ residenceHistory: applyPresentRadio(resHist, i, v) })}
              />
              <Button variant="ghost" size="icon" onClick={() => patch({ residenceHistory: resHist.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(5rem,1fr)]">
              <Input aria-label={`Residence ${i + 1} street address`} list={a.legalStreet?.trim() ? "known-addresses" : undefined} placeholder="Street address" value={h.address ?? ""} onChange={(e) => {
                const c = [...resHist]; c[i] = updateResidenceStreet(c[i], e.target.value, a); patch({ residenceHistory: c })
              }} />
              <Input aria-label={`Residence ${i + 1} apartment`} placeholder="Apt / unit" value={h.apt ?? ""} onChange={(e) => {
                const c = [...resHist]; c[i] = { ...c[i], apt: e.target.value }; patch({ residenceHistory: c })
              }} />
            </div>
            <div className="grid gap-2 sm:grid-cols-[2fr_5rem_6rem]">
              <Input aria-label={`Residence ${i + 1} city`} placeholder="City" value={h.city ?? ""} onChange={(e) => {
                const c = [...resHist]; c[i] = { ...c[i], city: e.target.value }; patch({ residenceHistory: c })
              }} />
              <Input aria-label={`Residence ${i + 1} state`} placeholder="State" value={h.state ?? ""} onChange={(e) => {
                const c = [...resHist]; c[i] = { ...c[i], state: e.target.value }; patch({ residenceHistory: c })
              }} />
              <Input aria-label={`Residence ${i + 1} ZIP code`} placeholder="ZIP" value={h.zip ?? ""} onChange={(e) => {
                const c = [...resHist]; c[i] = { ...c[i], zip: e.target.value }; patch({ residenceHistory: c })
              }} />
            </div>
            {/* The newest row is usually where they live now — offer it, never force it. */}
            {i === 0 && a.legalStreet?.trim() && (
              <UseHomeAddress
                a={a}
                current={h.address}
                onUse={(v) => {
                  const c = [...resHist]
                  c[0] = updateResidenceStreet(c[0], v, a)
                  patch({ residenceHistory: c })
                }}
              />
            )}
            {/* Country is required on the portal but defaults to the US — only ask abroad. */}
            <label className="flex items-center gap-1.5 text-xs text-text-mid">
              <input
                type="checkbox"
                checked={h.country !== undefined}
                onChange={(e) => { const c = [...resHist]; c[i] = { ...c[i], country: e.target.checked ? "" : undefined }; patch({ residenceHistory: c }) }}
                className="size-4 rounded border-input"
              />
              This address is outside the United States
            </label>
            {h.country !== undefined && (
              <Input aria-label={`Residence ${i + 1} country`} placeholder="Country" value={h.country ?? ""} onChange={(e) => { const c = [...resHist]; c[i] = { ...c[i], country: e.target.value }; patch({ residenceHistory: c }) }} />
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => patch({ residenceHistory: [...resHist, {}] })}>
          <Plus className="size-4" /> Add residence
        </Button>
        {checkHistory(resHist, "lived").map((n, i) => (
          <p key={i} className="flex items-start gap-2 rounded-md border-l-2 border-signal bg-signal/[0.06] p-2.5 text-xs text-text-mid">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-signal" /> <span>{n.message}</span>
          </p>
        ))}
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Places of employment — past 5 years</Label>
        <Hint>Q29 also asks for your five-year employment history — business name, address and occupation.</Hint>
        {empHist.map((h, i) => (
          <div key={i} className="space-y-2 rounded-md border border-hairline p-3">
            <div className="flex items-start justify-between gap-2">
              <HistoryDates
                fromMonth={h.fromMonth}
                toMonth={h.toMonth}
                onFrom={(v) => { const c = [...empHist]; c[i] = { ...c[i], fromMonth: v }; patch({ employmentHistory: c }) }}
                onTo={(v) => patch({ employmentHistory: applyPresentRadio(empHist, i, v) })}
              />
              <Button variant="ghost" size="icon" onClick={() => patch({ employmentHistory: empHist.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input aria-label={`Employment ${i + 1} business name`} placeholder="Business name" value={h.employerName ?? h.employer ?? ""} onChange={(e) => {
                // Writing the split field retires the legacy combined `employer`.
                const c = [...empHist]; c[i] = { ...c[i], employerName: e.target.value, employer: undefined }; patch({ employmentHistory: c })
              }} />
              <Input aria-label={`Employment ${i + 1} street address`} placeholder="Business street address" value={h.employerAddress ?? ""} onChange={(e) => {
                const c = [...empHist]; c[i] = { ...c[i], employerAddress: e.target.value }; patch({ employmentHistory: c })
              }} />
            </div>
            {/* The portal requires City / State / Zip for every past employer. */}
            <div className="grid gap-2 sm:grid-cols-[2fr_5rem_6rem]">
              <Input aria-label={`Employment ${i + 1} city`} placeholder="City" value={h.city ?? ""} onChange={(e) => {
                const c = [...empHist]; c[i] = { ...c[i], city: e.target.value }; patch({ employmentHistory: c })
              }} />
              <Input aria-label={`Employment ${i + 1} state`} placeholder="State" value={h.state ?? ""} onChange={(e) => {
                const c = [...empHist]; c[i] = { ...c[i], state: e.target.value }; patch({ employmentHistory: c })
              }} />
              <Input aria-label={`Employment ${i + 1} ZIP code`} placeholder="ZIP" value={h.zip ?? ""} onChange={(e) => {
                const c = [...empHist]; c[i] = { ...c[i], zip: e.target.value }; patch({ employmentHistory: c })
              }} />
            </div>
            <Input aria-label={`Employment ${i + 1} occupation`} placeholder="Occupation" value={h.occupation ?? ""} onChange={(e) => {
              const c = [...empHist]; c[i] = { ...c[i], occupation: e.target.value }; patch({ employmentHistory: c })
            }} />
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => patch({ employmentHistory: [...empHist, {}] })}>
          <Plus className="size-4" /> Add employment
        </Button>
        {checkHistory(empHist, "worked").map((n, i) => (
          <p key={i} className="flex items-start gap-2 rounded-md border-l-2 border-signal bg-signal/[0.06] p-2.5 text-xs text-text-mid">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-signal" /> <span>{n.message}</span>
          </p>
        ))}
      </div>

      {/* Training is carry-only. Premise Residence applicants should never be
          asked for a course that is not part of their selected path. */}
      {!premisesApplication && !guardTrack && (
      <div className="space-y-3">
        <Field
          label="Firearms-safety training (16hr classroom + 2hr live-fire)"
          hint="NYC requires this CCIA-approved course. If you haven't taken it yet, we'll match you with a verified instructor and schedule it for you."
        >
          <select
            aria-label="Training status"
            value={trainingStatus ?? ""}
            onChange={(e) => {
              const v = (e.target.value || undefined) as WizardAnswers["trainingStatus"]
              // Clearing to "planned" drops the completed-only details.
              patch(v === "planned" ? { trainingStatus: v, trainingInstructor: "", trainingDate: "" } : { trainingStatus: v })
            }}
            className={SELECT_CLASS}
          >
            <option value="">Select…</option>
            <option value="completed">I&apos;ve completed my training</option>
            <option value="planned">Not yet — I&apos;ll need to complete it</option>
          </select>
        </Field>

        {completed && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Training instructor (DCJS-approved)" hint="The certified instructor who ran your course — listed on your training certificate.">
              <Input
                placeholder="e.g. John Smith / ABC Firearms Training"
                value={a.trainingInstructor ?? ""}
                onChange={(e) => patch({ trainingInstructor: e.target.value })}
              />
            </Field>
            <Field label="Training completion date" required>
              <Input
                type="date"
                value={a.trainingDate ?? ""}
                onChange={(e) => patch({ trainingDate: e.target.value })}
                {...invalidAttrs(attempted && !a.trainingDate)}
              />
            </Field>
          </div>
        )}
        {trainingStatus === "planned" && (
          <p className="rounded-md border border-signal/30 bg-signal/5 p-3 text-xs text-text-mid">
            No problem — this is marked <b>not yet complete</b>. It won&apos;t block your other documents, and we&apos;ll
            help you book a course from the <b>Find a verified local instructor</b> step.
          </p>
        )}
      </div>
      )}

      {/* References — optional at intake */}
      <div className="space-y-2">
        <Label className="text-xs">
          Character references{unresolvedGuard ? " (requirements to be confirmed)" : refsNeeded > 0 ? ` (${refsNeeded} needed before filing)` : " (not required for renewals)"}
        </Label>
        {unresolvedGuard ? (
          <p className="rounded-md border border-signal/30 bg-signal/5 p-3 text-xs text-text-mid">You can add references later. Your team will confirm the requirements for your application category.</p>
        ) : refsNeeded > 0 && (
          <p className="rounded-md border border-signal/30 bg-signal/5 p-3 text-xs text-text-mid">
            <b>You can do this later.</b> Your license needs {refsNeeded === 2 ? "two" : "four"} people of good character,
            but you don&apos;t need them now — add any you already have, then finish the rest anytime from
            <b> Your checklist</b>. Leaving this empty won&apos;t stop you from completing intake.
          </p>
        )}
        <Hint>
          Add each person&apos;s email and we&apos;ll invite them to complete and notarize their reference for you —
          you don&apos;t have to chase paperwork.
        </Hint>
        {refs.map((r, i) => (
          <div key={i} className="flex gap-2">
            <Input aria-label={`Reference ${i + 1} full name`} placeholder="Full name" value={r.name} onChange={(e) => {
              const copy = [...refs]; copy[i] = { ...copy[i], name: e.target.value }; patch({ references: copy })
            }} />
            {/* Only a TYPED but malformed email is flagged — a blank one is fine
                (they can add it later); intake never blocks on references. */}
            <Input
              placeholder="name@email.com"
              aria-label={`Reference ${i + 1} email`}
              type="email"
              value={r.email ?? ""}
              onChange={(e) => {
                const copy = [...refs]; copy[i] = { ...copy[i], email: e.target.value }; patch({ references: copy })
              }}
              {...invalidAttrs(
                attempted && !!r.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim())
              )}
            />
            <Button variant="ghost" size="icon" onClick={() => patch({ references: refs.filter((_, j) => j !== i) })}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => patch({ references: [...refs, { name: "" }] })}>
          <Plus className="size-4" /> Add reference
        </Button>
      </div>

      {/* Preserve historical carry intake behavior while keeping the new
          Premise Residence path limited to its own relevant information. */}
      {!premisesApplication && !guardTrack && (
      <div className="space-y-2">
        <Label className="text-xs">Social-media accounts (last 3 years)</Label>
        <Hint>
          The NYPD License Division reviews applicants&apos; public social media. Listing your accounts up front shows
          good faith and avoids questions later. Add each account with its platform and username.
        </Hint>
        {(social.length ? social : [{ platform: "", handle: "" }]).map((s, i) => (
          <div key={i} className="flex gap-2">
            <select
              aria-label={`Social account ${i + 1} platform`}
              value={s.platform}
              onChange={(e) => updSocial(i, { platform: e.target.value })}
              className={cn(SELECT_CLASS, "max-w-[44%]")}
            >
              <option value="">Platform…</option>
              {SOCIAL_PLATFORMS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <Input
              placeholder="@username"
              aria-label={`Social account ${i + 1} username`}
              value={s.handle ?? ""}
              onChange={(e) => updSocial(i, { handle: e.target.value })}
            />
            {social.length > 0 && (
              <Button variant="ghost" size="icon" onClick={() => patch({ socialAccounts: social.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={social.some((s) => !s.platform.trim() && !s.handle.trim())}
            onClick={() =>
              patch({
                socialAccounts: social.length ? [...social, { platform: "", handle: "" }] : [{ platform: "", handle: "" }],
              })
            }
          >
            <Plus className="size-4" /> Add account
          </Button>
          <span className="text-[11px] text-text-low">No public accounts? Leave this empty.</span>
        </div>
      </div>
      )}

      {/* Conditional extras */}
      <div className="space-y-2 rounded-md border border-hairline p-3">
        <p className="text-xs text-text-low">Check any that apply — each adds the right document automatically:</p>
        <Check label="I am a military veteran (adds DD-214)" checked={!!a.isVeteran} onChange={(v) => patch({ isVeteran: v })} />
        <Check
          label="I am retired law enforcement (adds the Good Guy letter set; application fee waived)"
          checked={!!a.isRetiredLeo}
          onChange={(v) => patch({ isRetiredLeo: v })}
        />
        <Check label="I have legally changed my name (adds proof of name change)" checked={!!a.hasNameChange} onChange={(v) => patch({ hasNameChange: v })} />
        <Check label="I hold another firearms license (adds a copy of that license)" checked={!!a.hasOtherLicense} onChange={(v) => patch({ hasOtherLicense: v })} />
      </div>

      {/* Only one step renders at a time, so the shared datalist id is safe. */}
      <KnownAddresses id="known-addresses" a={a} />
    </div>
  )
}

function StepReview({ a, directGuard }: { a: WizardAnswers; directGuard: boolean }) {
  const counts = {
    cohabitants: a.cohabitants?.filter((c) => c.name?.trim()).length ?? 0,
    arrests: a.arrests?.length ?? 0,
    questionsYes: a.questionnaire?.filter((q) => q.yes).length ?? 0,
    references: a.references?.length ?? 0,
  }
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{directGuard ? "Review & complete" : "Review & generate"}</h2>
      <p className="text-sm text-muted-foreground">
        {directGuard ? "Review your answers before saving them to your armed guard case. Your team will confirm the appropriate application category before preparing the final checklist." : "We'll build your personalized requirements from these answers. Conditional documents are added automatically."}
      </p>
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        <li>Application: <b>{directGuard ? "Armed guard — category under review" : APPLICATION_TYPE_LABELS[applicationTypeFromLegacy(a) ?? "concealed_carry"]}</b></li>
        <li>Residence: <b>{a.residence === "non_resident" ? "Outside NYC" : "NYC"}</b></li>
        <li>Cohabitants: <b>{counts.cohabitants}</b></li>
        <li>Arrests / summonses: <b>{counts.arrests}</b></li>
        <li>Questionnaire &ldquo;yes&rdquo; answers: <b>{counts.questionsYes}</b></li>
        <li>References listed: <b>{counts.references}</b></li>
        <li>Veteran: <b>{a.isVeteran ? "yes" : "no"}</b></li>
      </ul>
    </div>
  )
}
