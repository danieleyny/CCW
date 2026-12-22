import { z } from "zod"

export function todayNY() {
  return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/New_York"}).format(new Date())
}

export const staffTraining = z.discriminatedUnion("mode", [
  z.object({ mode:z.literal("schedule"), caseId:z.uuid(), date:z.iso.date() }),
  z.object({ mode:z.literal("complete"), caseId:z.uuid(), date:z.iso.date().refine(d => d <= todayNY()),
    school:z.string().trim().min(1).max(160), certificate:z.uuid() })
])

export function trainingDates(date:string|null) {
  if (!date) return {p_date:null,p_expiry:null,p_note:null}
  const expires = new Date(date+"T00:00:00Z")
  expires.setUTCMonth(expires.getUTCMonth()+6)
  const end = expires.toISOString().slice(0,10)
  return {p_date:date,p_expiry:end,p_note:"Training completed "+date+" — "+
    (end < todayNY() ? "EXPIRED "+end+". A refresher is needed." : "valid for submission until "+end+".")}
}
