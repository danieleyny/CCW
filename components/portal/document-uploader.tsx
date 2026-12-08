"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Upload, ExternalLink, Loader2, ChevronDown, HelpCircle, Camera } from "lucide-react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { recordDocument } from "@/app/portal/actions"
import { validateFile } from "@/lib/files/validator"
import { compressImageFile } from "@/lib/files/compress"
import { StatusBadge } from "@/components/shared/status-badge"
import { StateChip } from "@/components/shared/state-chip"
import { docStateStyle, type DocState } from "@/lib/ui/doc-state"
import { DocumentExample } from "@/components/portal/document-example"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { DocumentType } from "@/lib/doc-types"
import type { SmartDocument } from "@/lib/requirements/smart-documents"

export interface CurrentDoc {
  status: string
  review_notes: string | null
  version: number
  signedUrl: string | null
  /**
   * Smart documents: set when this requirement is answered by a file the
   * applicant uploaded for a DIFFERENT requirement (a passport uploaded for
   * photo ID that also covers this date-of-birth item). Names that file so we
   * show "provided from …" instead of asking for the same document again.
   */
  sharedFromName?: string | null
  /** We accepted a file we still have to convert for the portal (a PDF photo). Reads as
   *  "we're preparing this" — never a rejection, and the applicant is not asked to re-upload. */
  preparingForPortal?: boolean
}

export function DocumentUploader({
  caseId,
  clientId,
  type,
  reqCode,
  label,
  description,
  current,
  photoSpec = false,
  smartKinds,
  conciergeVoice = false,
  shareIfAvailable = false,
  separateCamera = false,
  guide = null,
}: {
  caseId: string
  clientId: string
  type: DocumentType
  /** Which requirement this upload answers — IDN-01/02/03 all share one
   *  document type, so type alone can't say which item was just satisfied. */
  reqCode?: string
  label: string
  description?: string
  current: CurrentDoc | null
  /** V3-P4.2 — validate against the NYPD photo spec (square, 600–1200px). */
  photoSpec?: boolean
  /** Smart documents: kinds this requirement can be answered by. When present,
   *  the applicant picks what the file IS, and it's attached to every requirement
   *  that kind covers (a passport → photo ID + DOB + citizenship, uploaded once). */
  smartKinds?: SmartDocument[]
  /** CONCIERGE QA Phase 9 — warm done-for-you voice: a pending upload reads
   *  "Got it — we're checking this", not a raw PENDING chip. */
  conciergeVoice?: boolean
  /** An early collection prompt, not a claim that an absent file is overdue. */
  shareIfAvailable?: boolean
  /** Concierge cards expose file selection and phone capture as two clear actions.
   *  Other surfaces retain the existing single capture-enabled upload control. */
  separateCamera?: boolean
  /** CONCIERGE UX 2.1 — the registry's how-to, shown as a collapsible in the card. */
  guide?: {
    steps: string[]
    sourceUrl: string
    sourceLabel?: string
    example?: string
    multiple?: boolean
  } | null
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const hasSmart = !!smartKinds && smartKinds.length > 0
  const [kind, setKind] = useState<string>(hasSmart ? smartKinds![0].kind : "")
  const selectedKind = hasSmart ? smartKinds!.find((k) => k.kind === kind) : undefined

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    let file = e.target.files?.[0]
    e.target.value = "" // allow re-selecting the same file
    if (!file) return
    setUploadError(null)

    if (photoSpec) {
      // Finding 8 — getting a portal-shaped photo is OUR job, not the applicant's. Accept
      // any common image OR a PDF; we convert it server-side toward the portal's format
      // and passport dimensions. A light client compress keeps an image upload small
      // (incl. HEIC→JPEG); a PDF passes straight through and is flagged for a person.
      if (file.type !== "application/pdf") {
        file = await compressImageFile(file)
        toast.info("We'll format your photo to the portal's size for you.")
      }
    } else {
      // V3-P0.5 — downscale/re-encode phone photos (incl. HEIC→JPEG) before the
      // size check, so a 12 MB safe photo becomes a compliant ~2 MB JPEG.
      file = await compressImageFile(file)
    }

    // FMT-01: enforce size + type and sanitize the filename (the NYPD portal
    // silently rejects oversized files, wrong types, and "dirty" names). The photo is NO
    // LONGER image-only on our side — we accept a PDF and convert/flag it (finding 8).
    const check = validateFile({ name: file.name, size: file.size, imageOnly: false })
    if (!check.ok) {
      const message = check.errors[0] ?? "That file can't be uploaded."
      setUploadError(message)
      toast.error(message)
      return
    }

    setBusy(true)
    try {
      const supabase = createClient()
      const documentId = crypto.randomUUID()
      const path = `clients/${clientId}/${documentId}/${check.sanitizedName}`

      const { error: upErr } = await supabase.storage
        .from("documents")
        .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false })
      if (upErr) throw upErr

      // When a smart-document kind is chosen, the file's stored type follows the
      // kind (so a passport tagged under a residence item can't mis-store), and
      // documentKind drives the multi-attach on the server.
      const uploadType = selectedKind ? selectedKind.documentType : type
      const res = await recordDocument({
        documentId,
        caseId,
        type: uploadType,
        reqCode,
        documentKind: selectedKind?.kind,
        path,
        fileName: check.sanitizedName,
      })
      // A rejection returns a safe, specific reason (wrong type, too large) — show it,
      // not the generic fallback. The server already removed the stored object.
      if (res?.error) {
        setUploadError(res.error)
        toast.error(res.error, { duration: 9000 })
        return
      }
      toast.success(`Uploaded — ${label} is now pending review.`)
      router.refresh()
    } catch (err) {
      console.error(err)
      const message = "Upload didn't finish, so this item is still marked Not uploaded. Please try again. If it keeps happening, contact us for help."
      setUploadError(message)
      toast.error(message, { duration: 9000 })
    } finally {
      setBusy(false)
    }
  }

  const needsFix = current?.status === "rejected"
  // Smart documents: this requirement is already covered by a file uploaded for
  // another requirement. Show that, with a link — not an empty "upload it again".
  const sharedProvided = !!current?.sharedFromName && !needsFix

  // FOUR states, weight tracking how much ATTENTION each deserves — never opacity
  // alone. Each differs on border rail + surface + chip + icon.
  //   NEEDS YOU (outstanding) — the loudest card: brass rail, lifted surface.
  //   RECEIVED (uploaded, unreviewed) — brass rail, lifted, "we have it".
  //   CHANGES REQUESTED (rejected) — warn rail, lifted, loud enough to act on.
  //   APPROVED / PROVIDED — the QUIETEST card: thin green rail, flat surface.
  const approved = current?.status === "approved"
  const received = !!current && current.status === "pending" && !current.sharedFromName

  // Map this uploader's status to the ONE shared doc-state vocabulary (lib/ui/
  // doc-state). A smart-doc "provided by another file" re-tones to signal (received),
  // NOT green — green is staff acceptance only.
  const docState: DocState = needsFix
    ? "changes"
    : approved
      ? "approved"
      : received
        ? "received"
        : sharedProvided
          ? "received"
          : "needs_you"
  const style = docStateStyle(docState)
  const recede = conciergeVoice && style.quiet
  const stateClass = conciergeVoice ? cn(style.rail, style.surface) : "border bg-card"
  let uploadLabel = current ? (needsFix ? "Re-upload" : "Replace") : "Upload"
  if (sharedProvided) uploadLabel = "Upload a different file"
  if (separateCamera) {
    uploadLabel = current ? (needsFix ? "Choose replacement" : "Replace file") : "Choose a file"
    if (sharedProvided) uploadLabel = "Choose a different file"
  }

  return (
    <div className={cn("document-uploader rounded-lg p-4 transition-colors", stateClass)} data-document-state={docState}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={cn("text-sm", recede ? "font-normal text-text-mid" : "font-medium")}>{label}</div>
          {/* An approved/provided card recedes — no description, just the title + chip. */}
          {description && !recede && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {conciergeVoice ? (
          <StateChip state={docState} label={sharedProvided ? "Provided" : shareIfAvailable && !current ? "Share if available" : undefined} />
        ) : current ? (
          <StatusBadge status={current.status} />
        ) : (
          <span className="text-xs text-muted-foreground">Not uploaded</span>
        )}
      </div>

      {needsFix && current?.review_notes && (
        <p className="mt-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
          Needs a fix: {current.review_notes}
        </p>
      )}

      {/* Accepted a file we still have to format for the portal — OUR work, not a
          rejection, and we never ask the applicant to re-upload. */}
      {current?.preparingForPortal && (
        <p className="mt-2 rounded-md bg-signal/10 p-2 text-xs text-signal">
          Got it — we&apos;re preparing this for the portal. We&apos;ll convert it to the format NYPD needs for you; nothing more to do on your end.
        </p>
      )}

      {sharedProvided && (
        <div className="mt-3 rounded-md border border-ok/25 bg-ok/8 p-2.5">
          <p className="text-xs text-ok">
            Provided from <span className="font-medium">{current!.sharedFromName}</span> — the
            document you already uploaded also covers this. No need to send it again.
          </p>
        </div>
      )}

      {hasSmart && !sharedProvided && (
        <div className="mt-3 space-y-1.5">
          <label htmlFor={`kind-${reqCode}`} className="text-[13px] text-muted-foreground sm:text-xs">
            What is this document?
          </label>
          <select
            id={`kind-${reqCode}`}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            disabled={busy}
            className="h-[var(--tap)] w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:border-signal/50 focus-visible:ring-2 focus-visible:ring-signal/40 sm:h-10 sm:text-sm"
          >
            {smartKinds!.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
          {selectedKind && selectedKind.reqCodes.length > 1 && (
            <p className="rounded-md border border-ok/25 bg-ok/8 p-2 text-[11px] text-ok">
              One {selectedKind.label} covers your {selectedKind.covers}{" "}— upload it once and
              we&apos;ll attach it to each of those, no need to send it again.
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*,application/pdf"
          capture={separateCamera ? undefined : "environment"}
          className="hidden"
          onChange={onFile}
        />
        {separateCamera ? (
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={onFile}
          />
        ) : null}
        <Button
          size="sm"
          variant={style.quiet ? "ghost" : current ? "outline" : "default"}
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
          {uploadLabel}
        </Button>
        {separateCamera && !busy ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="size-4" /> Take a photo
          </Button>
        ) : null}
        {current?.signedUrl && (
          <Button asChild size="sm" variant="ghost">
            <a href={current.signedUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" /> View
            </a>
          </Button>
        )}
        {current && !sharedProvided && <span className="text-xs text-muted-foreground">v{current.version}</span>}
      </div>

      {uploadError && (
        <p role="alert" className="mt-2 rounded-md border border-destructive/25 bg-destructive/10 p-2 text-xs text-destructive">
          {uploadError}
        </p>
      )}

      {/* UX 2.1 — the registry's how-to, collapsed by default so the vault stays short */}
      {guide && guide.steps.length > 0 && (
        <details className="group mt-3 border-t border-hairline pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-signal">
            <HelpCircle className="size-3.5" /> How to get this
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <ol className="mt-2 space-y-1.5 text-xs text-text-mid">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-[10px] text-text-low">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          {guide.example && (
            <div className="mt-3 max-w-[220px]">
              <DocumentExample id={guide.example as never} />
            </div>
          )}
          <a
            href={guide.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-hairline px-2.5 py-1.5 text-xs font-medium text-signal transition-colors hover:bg-surface-2"
          >
            {guide.sourceLabel ?? "Official source"} <ExternalLink className="size-3" />
          </a>
        </details>
      )}
    </div>
  )
}
