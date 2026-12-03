"use client"

import { useState, useTransition, useEffect } from "react"
import { ChevronDown, Download, ExternalLink, FileText, Check, Stamp, PenLine, Users } from "lucide-react"
import { toast } from "sonner"
import type { Database } from "@/lib/supabase/types"
import { actionFor, isSignable, actionWetInk } from "@/lib/requirements/actions"
import { questionnaireFor } from "@/lib/requirements/questionnaires"
import { confirmAttestation, generateCompanionDocument } from "@/app/portal/requirements/actions"
import { QuestionnaireDialog } from "@/components/portal/questionnaire-dialog"
import { SignDocument } from "@/components/portal/sign-document"
import { DocumentExample } from "@/components/portal/document-example"
import { RequestHelpButton } from "@/components/portal/request-help-button"
import { SafeguardInvite } from "@/components/portal/safeguard-invite"
import { CopyLinkButton } from "@/components/portal/copy-link-button"
import { NotaryRoutes } from "@/components/shared/notary-options"
import type { DmvApplicant } from "@/lib/portal/requirement-view"
import { DocumentUploader, type CurrentDoc } from "@/components/portal/document-uploader"
import { smartDocumentsForRequirement } from "@/lib/requirements/smart-documents"
import { FeePanel, type FeeReceipts } from "@/components/portal/fee-panel"
import type { FeeSummary } from "@/lib/fees"
import { Button } from "@/components/ui/button"

type DocumentType = Database["public"]["Enums"]["document_type"]

export interface GeneratedDoc {
  id: string
  fileName: string | null
  url: string | null
  /** ISO timestamp, or null while it's still an unsigned DRAFT. */
  signedAt: string | null
}

export type RefPersonState = "not_invited" | "invited" | "opened" | "submitted" | "notarized"

export interface ReferenceProgress {
  /** How many notarized references this track needs (4 carry / 2 premises). */
  required: number
  /** `emailed` = recipient mail server accepted it; provider acceptance alone is not delivery. */
  people: { name: string; state: RefPersonState; emailed?: boolean; deliveryStatus?: string | null; token?: string | null }[]
  invitedCount: number
  notarizedCount: number
}

const REF_STATE_COPY: Record<RefPersonState, { label: string; tone: string }> = {
  not_invited: { label: "not invited yet", tone: "text-text-low" },
  invited: { label: "invited — waiting", tone: "text-text-mid" },
  opened: { label: "opened the link", tone: "text-signal" },
  submitted: { label: "submitted — getting notarized", tone: "text-brass" },
  notarized: { label: "done", tone: "text-ok" },
}

/**
 * The right inline action for a requirement — replacing the bare "Upload"
 * button that used to sit on every row regardless of what the item actually
 * needs. generate → questionnaire drawer; obtain → how-to + official link +
 * inline uploader; attest → a confirm.
 */
export function RequirementAction({
  reqCode,
  status,
  caseId,
  clientId,
  prefill,
  generated,
  current,
  referenceProgress,
  cohabitantProgress,
  signatureOnFile,
  feeSummary,
  feeReceipts,
  dmvApplicant,
  lockParty,
  isLeo,
  licenseTrack,
  isConcierge,
}: {
  reqCode: string
  status: string
  caseId: string
  clientId: string
  prefill: Record<string, unknown>
  generated?: GeneratedDoc | null
  /** The current uploaded document for this requirement, if any. */
  current?: CurrentDoc | null
  /** Per-reference progress — only used by the references roster card. */
  referenceProgress?: ReferenceProgress | null
  /** Per-person progress — only used by the cohabitants roster card. */
  cohabitantProgress?: ReferenceProgress | null
  /** Base64 PNG of the signature already on file for this case, if any. */
  signatureOnFile: string | null
  /** Personalized fee breakdown — only needed by FEE-01. */
  feeSummary?: FeeSummary | null
  feeReceipts?: FeeReceipts | null
  /** Applicant identity for the DMV-01 email-request draft (no SSN). */
  dmvApplicant?: DmvApplicant | null
  /** Co-authored document (Letter of Necessity) on a sponsored case: the viewing
   *  party. The other party's fields render read-only. Absent ⇒ nothing locked. */
  lockParty?: "applicant" | "sponsor"
  /** Law-enforcement applicant — unlocks the leoOnly disclosure (portal Q16). */
  isLeo?: boolean
  /** Licence track — scopes the Letter of Necessity statements to the track. */
  licenseTrack?: string | null
  /** Concierge case — unlocks the DMV "Request help" escape hatch (self-guided cases
   *  have no case team to route it to). */
  isConcierge?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [signing, setSigning] = useState(false)
  const [howTo, setHowTo] = useState(false)
  const [pending, startTransition] = useTransition()

  // Deep-link (#13): a "Your information" card links to /portal/checklist#<reqCode>.
  // Land the applicant in FRONT of the questionnaire, not merely near it — open the
  // dialog when the URL hash names this requirement.
  useEffect(() => {
    if (typeof window === "undefined") return
    // Deep-link: open the dialog on mount when the URL hash names this requirement —
    // a one-shot mount effect, not derivable during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.location.hash === `#${reqCode}` && !done) setOpen(true)
    // Run once on mount for this requirement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const action = actionFor(reqCode)
  if (!action || status === "na") return null
  const done = status === "satisfied"
  // WET-INK forms are never digitally signed: no signature pad — download, sign on
  // paper (before a notary OR a witness), then upload the completed copy (Part B).
  // Null for anything digitally signable or non-generate (e.g. the roster branch).
  const wet = actionWetInk(action)

  // ── generate ──────────────────────────────────────────────────────────────
  if (action.mode === "generate") {
    const q = questionnaireFor(action.questionnaireId ?? "")
    // A generated document is a DRAFT until it's signed. Say so plainly, and
    // make signing — not downloading — the obvious next move.
    const needsSignature = isSignable(action) && !!generated && !generated.signedAt
    return (
      <div className="mt-3 space-y-2">
        {/* SFG-01: the safeguard person completes and signs this themselves via a
            private link (witnessed, no notary). Filling it here yourself stays as a
            fallback below. */}
        {reqCode === "SFG-01" && !done && <SafeguardInvite caseId={caseId} />}
        <div className="flex flex-wrap items-center gap-2">
          {q && (
            <Button
              size="sm"
              variant={done || needsSignature ? "outline" : "default"}
              onClick={() => setOpen(true)}
            >
              <FileText className="mr-1.5 size-3.5" />
              {generated ? "Edit & regenerate" : action.actionLabel}
            </Button>
          )}
          {needsSignature && !signing && (
            <Button size="sm" onClick={() => setSigning(true)}>
              <PenLine className="mr-1.5 size-3.5" /> Review &amp; sign
            </Button>
          )}
          {generated?.url && (
            <Button size="sm" variant="outline" asChild>
              <a href={generated.url} target="_blank" rel="noreferrer">
                <Download className="mr-1.5 size-3.5" />
                {wet ? "Download the form" : generated.signedAt ? "Download" : "Read the draft"}
              </a>
            </Button>
          )}
          {action.companion && (
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await generateCompanionDocument(reqCode)
                  toast[r.error ? "error" : "success"](r.error ?? "Request letter ready in Documents.")
                })
              }
            >
              {action.companion.label}
            </Button>
          )}
        </div>

        {needsSignature && (
          <p className="flex items-start gap-1.5 rounded-md border border-brass/30 bg-brass/10 p-2 text-xs text-brass">
            <PenLine className="mt-0.5 size-3.5 shrink-0" />
            Draft — unsigned. It doesn&apos;t count toward your application until you sign it, and
            the date on it will be the date you sign.
          </p>
        )}

        {needsSignature && signing && (
          <SignDocument
            reqCode={reqCode}
            signatureOnFile={signatureOnFile}
            onSigned={() => setSigning(false)}
          />
        )}

        {/* B2 — the copy follows the wet-ink MODE. Notary forms get the notary routes
            panel; witness forms explicitly say NO notary is needed. */}
        {wet && generated && !done && (
          <p className="flex items-start gap-1.5 rounded-md border border-warn/30 bg-warn/10 p-2 text-xs text-warn">
            <Stamp className="mt-0.5 size-3.5 shrink-0" />
            {wet === "notary"
              ? "Your form is ready — filled and unsigned. Sign it in front of a notary (don't sign it beforehand), then upload the notarised copy. This item stays open until that copy is in."
              : "Your form is ready — filled and unsigned. Sign it in front of a witness — they sign and print their name in the witness block. No notary is needed. Then upload the completed copy; this item stays open until it's in."}
          </p>
        )}

        {action.example && !isConcierge ? <DocumentExample id={action.example} /> : null}

        {wet === "notary" && generated && !done && (
          <NotaryRoutes area={dmvApplicant?.address ?? ""} />
        )}

        {wet && generated && !done && action.documentType && (
          <DocumentUploader
            caseId={caseId}
            clientId={clientId}
            type={action.documentType as DocumentType}
            reqCode={reqCode}
            label="Upload the completed copy"
            current={current ?? null}
            separateCamera={isConcierge}
          />
        )}

        {q && (
          <QuestionnaireDialog
            open={open}
            onOpenChange={setOpen}
            reqCode={reqCode}
            questionnaire={q}
            initial={prefill}
            signatureOnFile={signatureOnFile}
            lockParty={lockParty}
            isLeo={isLeo}
            licenseTrack={licenseTrack}
          />
        )}
      </div>
    )
  }

  // ── obtain ────────────────────────────────────────────────────────────────
  if (action.mode === "obtain") {
    return (
      <div className="mt-3 space-y-2">
        {!isConcierge ? <button
          type="button"
          onClick={() => setHowTo((v) => !v)}
          className="flex items-center gap-1.5 text-sm font-medium text-signal transition-colors hover:text-foreground"
          aria-expanded={howTo}
        >
          <ChevronDown className={`size-4 transition-transform ${howTo ? "rotate-180" : ""}`} />
          How to get this
        </button> : null}

        {howTo && !isConcierge ? (
          <div className="rounded-md border border-hairline bg-surface-2/40 p-3">
            <ol className="ml-4 list-decimal space-y-1.5 text-sm text-text-mid">
              {(action.steps ?? []).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {action.sourceUrl && (
              <a
                href={action.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-signal underline"
              >
                {action.sourceLabel ?? "Official source"} <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        ) : null}

        {action.example && !isConcierge ? <DocumentExample id={action.example} /> : null}

        {/* REL-01: hand over BOTH release forms to download — employment + HIPAA
            medical. Filled with what we can; the applicant signs and brings the
            originals to their interview. */}
        {reqCode === "REL-01" && !done && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild variant="outline" size="sm">
              <a href="/portal/forms/release-employment" target="_blank" rel="noreferrer">
                <Download className="size-4" /> Employment records release
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="/portal/forms/release-medical" download="hipaa-medical-release.pdf">
                <Download className="size-4" /> Download HIPAA medical release
              </a>
            </Button>
            <p className="text-xs text-text-mid sm:col-span-2">
              Save the blank form to your device first. Open it in a PDF app, complete it,
              then save a copy with your answers. Sign it and upload the signed copy here.
              If your phone only offers Print, use a PDF app such as Adobe Acrobat Reader.
            </p>
          </div>
        )}

        {/* Notarized upload (e.g. a release) — the SAME in-person + online notary
            routes the reference and cohabitant flows offer, scoped to the area. */}
        {action.notaryRoutes && !done && (
          <div className="space-y-2">
            <NotaryRoutes area={dmvApplicant?.address ?? ""} />
          </div>
        )}

        {/* TRN-01/RNW-01: connect me with an instructor (email the case team). */}
        {(reqCode === "TRN-01" || reqCode === "RNW-01") && <RequestHelpButton kind="training" />}

        {/* DMV-01: the most-failed item — concierge cases get a "Request help" hatch. */}
        {reqCode === "DMV-01" && isConcierge && <RequestHelpButton kind="dmv" />}

        {!done && action.documentType && (
          <DocumentUploader
            caseId={caseId}
            clientId={clientId}
            type={action.documentType as DocumentType}
            reqCode={reqCode}
            label={action.actionLabel}
            current={current ?? null}
            photoSpec={reqCode === "PHO-01"}
            smartKinds={smartDocumentsForRequirement(reqCode)}
            separateCamera={isConcierge}
          />
        )}
      </div>
    )
  }

  // ── roster ────────────────────────────────────────────────────────────────
  // Documents somebody ELSE writes and notarizes. The applicant names them; each
  // person gets their own link. Nothing here is signed by the applicant, which
  // is why this can't be a "generate".
  if (action.mode === "roster") {
    const q = questionnaireFor(action.questionnaireId)
    // Living alone collapses this to ONE document the applicant signs themselves
    // (the sole-occupancy statement), so that path shows the normal
    // draft → sign → notarize controls instead of invitation copy.
    // Living alone → ONE document: the sole-occupancy statement. It is NOTARISED
    // (COH-01), so — like every notary document — the applicant signs it IN FRONT OF
    // THE NOTARY, never digitally beforehand (a jurat can't be sworn over a pre-placed
    // signature, and we reject one). Flow: download → notarise → upload.
    const soleOccupancy = action.roster === "cohabitants" && !!generated
    // References already invited → the primary button becomes a reminder resend.
    const refsInvited = action.roster === "references" && (referenceProgress?.invitedCount ?? 0) > 0
    // Provider acceptance is not delivery. Keep pending and failed invitations
    // separate so this card never claims an inbox received a message prematurely.
    const invitedRefPeople = (referenceProgress?.people ?? []).filter((p) => p.state !== "not_invited")
    const awaitingRefPeople = invitedRefPeople.filter((p) => p.state === "invited")
    const failedDeliveryRefs = awaitingRefPeople.filter((p) => ["skipped", "bounced", "complained", "failed", "suppressed"].includes(p.deliveryStatus ?? ""))
    const delayedDeliveryRefs = awaitingRefPeople.filter((p) => p.deliveryStatus === "delayed")
    const pendingDeliveryRefs = awaitingRefPeople.filter((p) => ["accepted", "scheduled", "sent"].includes(p.deliveryStatus ?? ""))
    const referenceStatusCopy = !refsInvited
      ? "Each reference writes and notarizes their own letter through a private link. This completes when the notarized letters are uploaded."
      : failedDeliveryRefs.length > 0
        ? `We couldn't deliver the invitation to ${failedDeliveryRefs.map((p) => p.name).join(", ")}. Check the address, resend, or copy the private link below. This completes when the notarized letters are uploaded.`
        : delayedDeliveryRefs.length > 0
          ? `Delivery to ${delayedDeliveryRefs.map((p) => p.name).join(", ")} is delayed. You can wait for another attempt or copy the private link below. This completes when the notarized letters are uploaded.`
          : pendingDeliveryRefs.length > 0
            ? "Your reference emails were accepted and are awaiting delivery confirmation. You can copy each private link below as a backup."
            : "Your reference emails were delivered. Each reference completes their own letter through the private link; this finishes when the notarized copies are uploaded."

    return (
      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {q && (
            <Button
              size="sm"
              variant={done || soleOccupancy || refsInvited ? "outline" : "default"}
              onClick={() => setOpen(true)}
            >
              <Users className="mr-1.5 size-3.5" />
              {soleOccupancy ? "Edit my answer" : refsInvited ? "Send reminder" : action.actionLabel}
            </Button>
          )}
          {generated?.url && (
            <Button size="sm" variant="outline" asChild>
              <a href={generated.url} target="_blank" rel="noreferrer">
                <Download className="mr-1.5 size-3.5" />
                {wet ? "Download the form" : generated.signedAt ? "Download" : "Read the draft"}
              </a>
            </Button>
          )}
          {!soleOccupancy && (
            <Button size="sm" variant="outline" asChild>
              <a href={action.manageHref}>
                <ExternalLink className="mr-1.5 size-3.5" />
                {action.roster === "references" ? "Manage invitations" : "Manage household"}
              </a>
            </Button>
          )}
        </div>

        {(() => {
          // One tracker for both rosters — references and household affidavits
          // share the same five-state journey, so they read identically.
          const progress = action.roster === "references" ? referenceProgress : cohabitantProgress
          if (!progress || progress.people.length === 0) return null
          return (
            <div className="rounded-md border border-hairline bg-surface-2/40 p-3">
              <p className="mb-2 text-xs font-medium text-text-mid">
                {action.roster === "references" ? "Reference progress" : "Affidavit progress"} —{" "}
                {progress.notarizedCount} of {progress.required} notarized
              </p>
              <ul className="space-y-1 text-sm">
                {progress.people.map((p, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="truncate text-text-mid">{p.name}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className={`text-[11px] ${REF_STATE_COPY[p.state].tone}`}>{REF_STATE_COPY[p.state].label}</span>
                      {/* Copy-link on every invited row (finding 5) — the only way to share
                          the link when the email didn't send. Inline confirm, no toast. */}
                      {p.token && p.state !== "notarized" && (
                        <CopyLinkButton token={p.token} basePath={action.roster === "references" ? "/r/" : "/c/"} silent />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })()}

        {!done && (
          <p className="flex items-start gap-1.5 rounded-md border border-warn/30 bg-warn/10 p-2 text-xs text-warn">
            <Stamp className="mt-0.5 size-3.5 shrink-0" />
            {soleOccupancy
              ? "Don't sign it yet — take it to a notary and sign it in front of them, then upload the notarized copy. That's what completes this."
              : action.roster === "references"
                ? referenceStatusCopy
                : "Each adult in your home signs and notarizes their own affidavit through a private link. This completes when the notarized copies are uploaded."}
          </p>
        )}

        {soleOccupancy && !done && (
          <div className="space-y-3">
            <NotaryRoutes area={dmvApplicant?.address ?? ""} />
            {action.documentType && (
              <DocumentUploader
                caseId={caseId}
                clientId={clientId}
                type={action.documentType as DocumentType}
                reqCode={reqCode}
                label="Upload the notarized copy"
                current={current ?? null}
                separateCamera={isConcierge}
              />
            )}
          </div>
        )}

        {q && (
          <QuestionnaireDialog
            open={open}
            onOpenChange={setOpen}
            reqCode={reqCode}
            questionnaire={q}
            initial={prefill}
            signatureOnFile={signatureOnFile}
            lockParty={lockParty}
            isLeo={isLeo}
            licenseTrack={licenseTrack}
          />
        )}
      </div>
    )
  }

  // ── attest: the fee-readiness panel ───────────────────────────────────────
  // FEE-01 used to be a paragraph and a Confirm button, asking people to vouch
  // for money they had never been shown. Now they see exactly what they owe.
  if (action.mode === "attest" && action.panel === "fees" && feeSummary) {
    return (
      <FeePanel
        reqCode={reqCode}
        summary={feeSummary}
        receipts={feeReceipts ?? { nypd: false, fingerprint: false }}
        caseId={caseId}
        clientId={clientId}
        done={done}
      />
    )
  }

  // ── attest ────────────────────────────────────────────────────────────────
  return (
    <div className="mt-3">
      {done ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-ok">
          <Check className="size-3.5" /> Confirmed
        </span>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await confirmAttestation(reqCode)
              toast[r.error ? "error" : "success"](r.error ?? "Confirmed.")
            })
          }
        >
          {action.actionLabel}
        </Button>
      )}
    </div>
  )
}
