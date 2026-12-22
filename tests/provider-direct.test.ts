import { expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { brand } from "@/config/brand"
import { POST } from "@/app/api/training/register/route"
import { POST as waitlist } from "@/app/api/training/waitlist/route"
import { GET as cleanup } from "@/app/api/cron/training-cleanup/route"
import { existsSync,readFileSync } from "node:fs"

const {mail,insert,upsert,eq,del} = vi.hoisted(()=>({
  mail:vi.fn(async()=>({ok:true})),insert:vi.fn(),upsert:vi.fn(),eq:vi.fn().mockReturnThis(),del:vi.fn().mockReturnThis(),
}))
vi.mock("@/lib/email",()=>({sendEmail:mail}))
vi.mock("@/lib/rate-limit",()=>({rateLimit:async()=>true, clientIpFrom:()=>"local"}))
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({
  from(){return this},select(){return this},eq,insert,upsert, delete:del,
  lt:()=>({data:[{id:"stale"}]}),in:()=>({}),data:[],
  maybeSingle:async()=>({data:{id:"fixture",status:"open",title:"Class",location_public:"NY",price_cents:57500,sessions:[{date:"2099-01-03",start:"09:00",end:"17:00"}]}})
})}))
const lead={classId:"00000000-0000-4000-8000-000000000010",firstName:"Sample",lastName:"Test",mobilePhone:"2125550100",email:"USER@example.test",note:"Weekend only",smsOptIn:true}
const req=(body:unknown)=>new NextRequest("http://localhost",{method:"POST",body:JSON.stringify(body)})
it("saves a request, emails both parties, and handles duplicate and closed classes without sending again",async()=>{
 insert.mockResolvedValueOnce({error:null})
 expect((await POST(req(lead))).status).toBe(200)
 expect(insert).toHaveBeenCalledWith(expect.objectContaining({status:"requested",email:"user@example.test",sms_opt_in:true,note:lead.note}))
 expect(mail).toHaveBeenCalledWith(expect.objectContaining({to:brand.contact.email,text:expect.stringContaining(lead.note)}))
 expect(mail).toHaveBeenCalledWith(expect.objectContaining({to:"user@example.test",text:expect.stringMatching(/pay them directly/i)}))
 expect(JSON.stringify(mail.mock.calls)).not.toMatch(/receipt|refund-policy/i)
 for(const code of ["23505","P0001"]){
  insert.mockResolvedValueOnce({error:{code}})
  expect((await POST(req(lead))).status).toBe(409)
 }
 expect((await POST(req({...lead,dob:"1990-01-01"}))).status).toBe(400)
 expect(mail).toHaveBeenCalledTimes(2)
})
it("keeps the waitlist and limits both cleanup reads and deletes to stale pending payments",async()=>{
 upsert.mockResolvedValueOnce({error:null})
 expect((await waitlist(req({email:lead.email,classId:lead.classId}))).status).toBe(200)
 vi.stubEnv("CRON_SECRET","test")
 try {
  await cleanup(new NextRequest("http://localhost",{headers:{authorization:"Bearer test"}}))
  expect(del).toHaveBeenCalledOnce()
  expect(eq.mock.calls.filter(([k,v])=>k==="status"&&v==="pending_payment")).toHaveLength(2)
 } finally {vi.unstubAllEnvs()}
})
it("has no training checkout surface",()=>{
 for(const f of ["app/api/training/id-upload-url/route.ts","app/api/training/registration-status/route.ts","components/marketing/training/TrainingPayment.tsx"]) expect(existsSync(f)).toBe(false)
 for(const f of ["app/api/training/register/route.ts","lib/training/server.ts","components/marketing/training/TrainingSection.tsx","app/admin/training/actions.ts"]) expect(readFileSync(f,"utf8")).not.toMatch(/stripe|paymentIntents/i)
 expect(readFileSync("app/api/stripe/webhook/route.ts","utf8")).not.toContain("training_registrations")
})
