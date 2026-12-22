"use client"
import {useTransition} from "react"
import {toast} from "sonner"
import {Button} from "@/components/ui/button"
import {Input} from "@/components/ui/input"
import {recordTraining} from "@/app/admin/record-training"
import {ViewButton} from "./document-review"
import {openCaseDocument} from "@/app/admin/cases/[id]/application-actions"

export function TrainingRecord({caseId,scheduled,completed,school,certificate,files,today}:{
  caseId:string, scheduled:string|null, completed:string|null, school:string|null, certificate:string|null,
  files:{id:string,name:string}[],today:string
}) {
  const [busy,start]=useTransition()
  function submit(mode:"schedule"|"complete",data:FormData) {
    start(async()=>{
      const error=await recordTraining({...Object.fromEntries(data),caseId,mode})
      if(error) toast.error(error)
      else toast.success(mode==="schedule"?"Training scheduled":"Training recorded")
    })
  }
  return <section className="rounded-xl border bg-card p-5 space-y-5 text-sm">
    <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();submit("schedule",new FormData(e.currentTarget))}}>
      <label>Scheduled date<Input type="date" name="date" defaultValue={scheduled??""} required/></label>
      <Button variant="outline" disabled={busy}>Mark training scheduled</Button>
    </form>
    <form className="grid gap-4 border-t pt-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();submit("complete",new FormData(e.currentTarget))}}>
      <h3 className="font-semibold text-lg sm:col-span-2">Record training</h3>
      <label>Date completed<Input type="date" name="date" max={today} defaultValue={completed??""} required/></label>
      <label>Trainer or school<Input name="school" maxLength={160} defaultValue={school??""} required/></label>
      <label className="min-w-0 sm:col-span-2">Uploaded certificate
        <select className="block w-full bg-background rounded-md border p-2" name="certificate" required defaultValue={certificate??""}>
          <option value="">Choose a certificate</option>
          {files.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      <p className="sm:col-span-2 text-muted-foreground">{!files.length && "Upload a training certificate in Documents first. "}Saving these details does not approve the certificate. Review it separately in Documents.</p>
      <Button disabled={busy||!files.length}>{school?"Update training":"Save training"}</Button>
    </form>
    {certificate && <div>Recorded certificate <ViewButton documentId={certificate} openDocument={openCaseDocument}/></div>}
  </section>
}
