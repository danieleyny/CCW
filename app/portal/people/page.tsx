import { requirePaidPortal } from "@/lib/portal/paid-gate"
import { Send, CheckCircle2, Ban, AlertTriangle } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { getMyCase } from "@/lib/portal"
import { cohabitantState } from "@/lib/cohabitants/process"
import {
  ReferenceCollector,
  CohabitantCollector,
  type ReferenceRow,
  type CohabitantRow,
} from "@/components/portal/collectors"
import { requiredReferences } from "@/lib/intake/schema"
import type { WizardAnswers } from "@/lib/intake/answers"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { NotarizedUpload } from "@/components/portal/notarized-upload"
import { CopyLinkButton } from "@/components/portal/copy-link-button"
import {
  sendReferenceRequest,
  sendCohabitantRequest,
  recordReferenceUpload,
  recordCohabitantUpload,
  revokeReferenceLink,
  revokeCohabitantLink,
} from "./actions"
import { getMessages } from "@/lib/i18n"
import { interpolate } from "@/lib/i18n/interpolate"
import type { ApplicationType } from "@/lib/application-types"

export async function generateMetadata() {
  const t = await getMessages()
  return { title: t.ui.peopleTitle }
}

/** Soft-verify signal: the invitee confirmed an email different from the one you entered. */
function emailMismatch(onFile?: string | null, confirmed?: string | null): boolean {
  if (!onFile || !confirmed) return false
  return onFile.trim().toLowerCase() !== confirmed.trim().toLowerCase()
}

const deliveryProblemStatuses = new Set(["skipped", "delayed", "bounced", "complained", "failed", "suppressed"])
const hardDeliveryFailureStatuses = new Set(["skipped", "bounced", "complained", "failed", "suppressed"])

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  await requirePaidPortal()
  // The checklist deep-links straight to the roster it's asking about, so
  // "Manage household" lands on household rather than making them find the tab.
  const { tab } = await searchParams
  const initialTab = tab === "household" ? "household" : "references"

  const [myCase, messages] = await Promise.all([getMyCase(), getMessages()])
  const t = messages.ui
  if (!myCase) {
    return (
      <p className="rounded-lg border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
        {messages.common.noCase}
      </p>
    )
  }

  const supabase = await createClient()
  // Track-aware reference count: carry_guard / special_carry_guard need TWO, not four.
  const [{ data: kase }, { data: intake }] = await Promise.all([
    supabase.from("cases").select("license_track, is_renewal").eq("id", myCase.id).maybeSingle(),
    supabase.from("intake_sessions").select("answers").eq("case_id", myCase.id).maybeSingle(),
  ])
  const requiredRefs = requiredReferences((intake?.answers ?? {}) as WizardAnswers, {
    isRenewal: kase?.is_renewal ?? false,
    licenseTrack: (kase?.license_track as "carry_guard" | "special_carry_guard" | undefined) ?? undefined,
    applicationType: myCase.application_type as ApplicationType | null,
  })

  const [refs, cohabs, reqs] = await Promise.all([
    supabase
      .from("character_references")
      .select("id, name, relationship, is_family, contact_email, notarized, received")
      .eq("case_id", myCase.id)
      .order("created_at"),
    supabase
      .from("cohabitants")
      .select("id, name, relationship, affidavit_status, contact_email, confirmed_email, token, token_revoked_at, opened_at")
      .eq("case_id", myCase.id)
      .order("created_at"),
    supabase
      .from("reference_requests")
      .select("reference_id, status, token, confirmed_email, emailed, email_delivery_status, email_delivery_detail")
      .eq("case_id", myCase.id),
  ])
  const reqByRef = new Map((reqs.data ?? []).map((r) => [r.reference_id, r]))
  const deliveryProblems = (refs.data ?? []).filter((r) => {
    const status = reqByRef.get(r.id)?.email_delivery_status
    return deliveryProblemStatuses.has(status ?? "") && !r.received && !r.notarized
  })

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">{t.peopleTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.peopleDescription}
        </p>
      </div>

      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="references">{t.references} ({refs.data?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="household">{t.household} ({cohabs.data?.length ?? 0})</TabsTrigger>
        </TabsList>
        <TabsContent value="references" className="mt-4 space-y-6">
          <ReferenceCollector caseId={myCase.id} references={(refs.data ?? []) as ReferenceRow[]} required={requiredRefs} />

          {(refs.data ?? []).length > 0 && (
            <div>
              <h2 className="engraved mb-2 text-text-low">{t.outreach}</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                {t.outreachDescription}
              </p>
              {deliveryProblems.length > 0 && (
                <div className="mb-3 flex gap-2 rounded-lg border border-warn/35 bg-warn/10 p-3 text-sm text-warn">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p>
                    {deliveryProblems.length === 1 ? t.referenceDeliveryNoticeOne : interpolate(t.referenceDeliveryNoticeMany, { count: String(deliveryProblems.length) })}
                  </p>
                </div>
              )}
              <ul className="space-y-2">
                {(refs.data ?? []).map((r) => {
                  const req = reqByRef.get(r.id)
                  const reqSt = req?.status
                  const deliveryStatus = req?.email_delivery_status
                  const hardDeliveryFailure = hardDeliveryFailureStatuses.has(deliveryStatus ?? "")
                  const delayedDelivery = deliveryStatus === "delayed"
                  const label = r.notarized
                    ? t.notarized
                    : r.received
                      ? t.responded
                      : reqSt === "opened"
                        ? t.openedLink
                        : hardDeliveryFailure
                          ? t.deliveryFailed
                          : delayedDelivery
                            ? t.deliveryDelayed
                            : deliveryStatus === "delivered"
                              ? t.emailDelivered
                        : reqSt
                          ? t.emailSent
                          : t.notInvited
                  const tone = r.notarized
                    ? "bg-ok/12 text-ok"
                    : r.received
                      ? "bg-signal-dim text-signal"
                      : hardDeliveryFailure
                        ? "bg-danger/12 text-danger"
                        : delayedDelivery
                          ? "bg-warn/12 text-warn"
                      : "bg-surface-2 text-text-mid"
                  return (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium">{r.name}</span>
                        {r.contact_email ? (
                          <span className="text-text-low"> · {r.contact_email}</span>
                        ) : (
                          <span className="text-warn"> · {t.addEmailInvite}</span>
                        )}
                        {emailMismatch(r.contact_email, req?.confirmed_email) && (
                          <span className="mt-0.5 block text-[11px] text-warn">
                            {interpolate(t.differentEmail, { email: req?.confirmed_email ?? "" })}
                          </span>
                        )}
                        {!r.received && deliveryProblemStatuses.has(deliveryStatus ?? "") && (
                          <span className={`mt-0.5 block text-[11px] ${hardDeliveryFailure ? "text-danger" : "text-warn"}`}>
                            {hardDeliveryFailure ? t.deliveryFailedHelp : t.deliveryDelayedHelp}
                            {req?.email_delivery_detail ? ` ${req.email_delivery_detail}` : ""}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${tone}`}>
                          {r.notarized && <CheckCircle2 className="size-3" />}
                          {label}
                        </span>
                        {!r.notarized && req?.token && <CopyLinkButton token={req.token} basePath="/r/" />}
                        {!r.notarized && (
                          <NotarizedUpload targetId={r.id} clientId={myCase.client_id} record={recordReferenceUpload} />
                        )}
                        {!r.notarized && r.contact_email && (
                          <form action={sendReferenceRequest}>
                            <input type="hidden" name="referenceId" value={r.id} />
                            <Button type="submit" size="sm" variant="outline">
                              <Send className="size-3.5" />
                              {reqSt ? t.resend : t.sendLink}
                            </Button>
                          </form>
                        )}
                        {!r.notarized && req?.token && (
                          <form action={revokeReferenceLink}>
                            <input type="hidden" name="referenceId" value={r.id} />
                            <Button type="submit" size="sm" variant="ghost" className="text-text-low">
                              <Ban className="size-3.5" /> {t.revoke}
                            </Button>
                          </form>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </TabsContent>
        <TabsContent value="household" className="mt-4 space-y-6">
          <CohabitantCollector caseId={myCase.id} cohabitants={(cohabs.data ?? []) as CohabitantRow[]} />

          {(cohabs.data ?? []).length > 0 && (
            <div>
              <h2 className="engraved mb-2 text-text-low">{t.affidavits}</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                {t.affidavitsDescription}
              </p>
              <ul className="space-y-2">
                {(cohabs.data ?? []).map((c) => {
                  const st = c.affidavit_status
                  // Same journey states the reference list shows — including
                  // "opened link", so the applicant can tell silence from progress.
                  const state = cohabitantState(c)
                  const label =
                    state === "notarized"
                      ? t.notarized
                      : state === "submitted"
                        ? t.confirmed
                        : state === "opened"
                          ? t.openedLink
                          : state === "invited"
                            ? t.invited
                            : t.notInvited
                  const tone = st === "notarized" ? "bg-ok/12 text-ok" : st === "received" ? "bg-signal-dim text-signal" : "bg-surface-2 text-text-mid"
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium">{c.name}</span>
                        {c.contact_email ? (
                          <span className="text-text-low"> · {c.contact_email}</span>
                        ) : (
                          <span className="text-warn"> · {t.addEmailInvite}</span>
                        )}
                        {emailMismatch(c.contact_email, c.confirmed_email) && (
                          <span className="mt-0.5 block text-[11px] text-warn">
                            {interpolate(t.differentEmail, { email: c.confirmed_email ?? "" })}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${tone}`}>
                          {st === "notarized" && <CheckCircle2 className="size-3" />}
                          {label}
                        </span>
                        {st !== "notarized" && c.token && <CopyLinkButton token={c.token} basePath="/c/" />}
                        {st !== "notarized" && (
                          <NotarizedUpload targetId={c.id} clientId={myCase.client_id} record={recordCohabitantUpload} />
                        )}
                        {st !== "notarized" && c.contact_email && (
                          <form action={sendCohabitantRequest}>
                            <input type="hidden" name="cohabitantId" value={c.id} />
                            <Button type="submit" size="sm" variant="outline">
                              <Send className="size-3.5" />
                              {c.token ? t.resend : t.sendLink}
                            </Button>
                          </form>
                        )}
                        {st !== "notarized" && c.token && (
                          <form action={revokeCohabitantLink}>
                            <input type="hidden" name="cohabitantId" value={c.id} />
                            <Button type="submit" size="sm" variant="ghost" className="text-text-low">
                              <Ban className="size-3.5" /> {t.revoke}
                            </Button>
                          </form>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
