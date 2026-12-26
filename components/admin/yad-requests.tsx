"use client"

import { useState, useTransition } from "react"
import { Copy, Mail, Phone } from "lucide-react"
import { toast } from "sonner"
import { updatePartnerLead } from "@/app/admin/training/partner-actions"
import { Button } from "@/components/ui/button"
import { YAD_EMAIL } from "@/content/training/yad"
import type { AdminPartnerLead, PartnerLeadStatus } from "@/lib/admin/partner-leads"
import { cn } from "@/lib/utils"

const STATUS: Record<PartnerLeadStatus, string> = {
  new: "New",
  introduced: "Introduced",
  booked: "Booked",
  closed: "Closed",
}

const day = (value: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(new Date(value))

function Request({ lead }: { lead: AdminPartnerLead }) {
  const [notes, setNotes] = useState(lead.notes)
  const [pending, startTransition] = useTransition()

  function save(change: { status?: PartnerLeadStatus; notes?: string }, done: string) {
    startTransition(async () => {
      const result = await updatePartnerLead({ id: lead.id, ...change })
      if (result.ok) toast.success(done)
      else toast.error(result.error)
    })
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(lead.introduction.body)
      toast.success("Introduction copied.", { description: `Paste it into an email to ${YAD_EMAIL}.` })
    } catch {
      toast.error("Your browser blocked copying. Use Email YAD instead.")
    }
  }

  return (
    <li className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#101828]">
          {lead.name}
          {lead.isTest ? <span className="rounded-full border border-[#D0D5DD] bg-[#F2F4F7] px-2 py-0.5 text-[10.5px] font-semibold text-[#475467]">Test</span> : null}
        </p>
        <a className="mt-1 flex min-h-8 items-center gap-2 text-xs text-[#475467] underline underline-offset-4" href={`tel:${lead.mobile.replace(/[^\d+]/g, "")}`}><Phone className="size-3.5" aria-hidden />{lead.mobile}</a>
        <a className="flex min-h-8 items-center gap-2 break-all text-xs text-[#475467] underline underline-offset-4" href={`mailto:${lead.email}`}><Mail className="size-3.5 shrink-0" aria-hidden />{lead.email}</a>
        <p className="mt-1 text-[10.5px] text-[#667085]">{day(lead.createdAt)}{lead.foundThrough ? `. Found us through ${lead.foundThrough}` : ""}</p>
      </div>
      <div className="min-w-0 text-xs leading-5 text-[#475467]">
        <p className="text-sm font-semibold text-[#101828]">{lead.className}</p>
        <p>{lead.group}, {lead.price}</p>
        <p>{lead.location}</p>
        {lead.address ? <p className="text-[#101828]">{lead.address}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" className="bg-[#14254A] text-white hover:bg-[#1E3563]" onClick={copy}><Copy className="size-4" />Copy introduction</Button>
          <Button asChild size="sm" variant="outline"><a href={`mailto:${YAD_EMAIL}?cc=${encodeURIComponent(lead.email)}&subject=${encodeURIComponent(lead.introduction.subject)}&body=${encodeURIComponent(lead.introduction.body)}`}>Email YAD</a></Button>
        </div>
      </div>
      <div className="grid content-start gap-2">
        <label className="grid gap-1 text-[11px] font-semibold text-[#667085]">
          Status
          <select
            className={cn("h-9 rounded-lg border bg-white px-2 text-sm font-medium text-[#101828]", lead.status === "new" ? "border-[#D9B25F] bg-[#FFF8E7]" : "border-black/15")}
            value={lead.status}
            disabled={pending}
            onChange={(event) => {
              const status = event.target.value as PartnerLeadStatus
              save({ status }, `${lead.name} is marked ${STATUS[status].toLowerCase()}.`)
            }}
          >
            {(Object.keys(STATUS) as PartnerLeadStatus[]).map((key) => <option key={key} value={key}>{STATUS[key]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#667085]">
          Notes
          <textarea className="min-h-16 rounded-lg border border-black/15 bg-white px-2 py-1.5 text-sm font-normal text-[#101828]" value={notes} maxLength={2000} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {notes.trim() !== lead.notes ? <Button size="sm" variant="outline" className="justify-self-start" disabled={pending} onClick={() => save({ notes }, "Notes saved.")}>Save notes</Button> : null}
      </div>
    </li>
  )
}

/** Class requests from /yad. Nothing goes to YAD until staff introduce the client. */
export function YadRequests({ leads }: { leads: AdminPartnerLead[] | null }) {
  const [showAll, setShowAll] = useState(false)
  const open = leads?.filter((lead) => lead.status === "new" || lead.status === "introduced") ?? []
  const rows = showAll ? leads ?? [] : open
  const waiting = leads?.filter((lead) => lead.status === "new").length ?? 0
  return (
    <section aria-labelledby="yad-title" className="mx-auto mb-6 w-full max-w-[1500px] overflow-hidden rounded-2xl border border-black/[.08] bg-white text-[#101828] shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[.07] px-4 py-4 sm:px-5">
        <div>
          <h2 id="yad-title" className="font-[family-name:var(--font-title)] text-2xl font-semibold">YAD requests</h2>
          <p className="mt-1 text-xs text-[#667085]">{waiting ? `${waiting} waiting for an introduction.` : "No one is waiting for an introduction."} Clients pay YAD directly.</p>
        </div>
        {leads && leads.length > open.length ? <Button size="sm" variant="outline" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show open only" : `Show all ${leads.length}`}</Button> : null}
      </header>
      {leads === null ? (
        <p role="alert" className="px-5 py-6 text-sm text-[#805B00]">This list couldn’t be loaded. If YAD requests were just added, the database update still needs to run.</p>
      ) : rows.length ? (
        <ul className="divide-y divide-black/[.07]">{rows.map((lead) => <Request key={lead.id} lead={lead} />)}</ul>
      ) : (
        <p className="px-5 py-6 text-sm text-[#667085]">{leads.length ? "Every request is booked or closed." : "Requests from the YAD page will appear here."}</p>
      )}
    </section>
  )
}
