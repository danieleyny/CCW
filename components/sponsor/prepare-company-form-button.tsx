"use client"

import { useTransition } from "react"
import { FileDown, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { prepareSponsorForm } from "@/app/sponsor/actions"
import { Button } from "@/components/ui/button"

/** SPN-01: download the official form pre-filled with company information only. The
 *  company completes the officer/business fields + notarised signatures, then
 *  uploads the finished form. */
export function PrepareCompanyFormButton({ caseId, ready = true }: { caseId: string; ready?: boolean }) {
  const [pending, start] = useTransition()
  return (
    <Button
      size="sm"
      variant="ghost"
      className="min-h-[36px]"
      disabled={pending || !ready}
      title={ready ? undefined : "Complete your company profile first — the form is pre-filled from it."}
      onClick={() =>
        start(async () => {
          const r = await prepareSponsorForm(caseId)
          if (r.error || !r.url) {
            toast.error(r.error ?? "Couldn't prepare the form.")
            return
          }
          window.open(r.url, "_blank", "noopener,noreferrer")
        })
      }
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <FileDown className="size-3.5" />}
      <span className="ml-1">Pre-filled form</span>
    </Button>
  )
}
