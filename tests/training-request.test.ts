import { expect, it, vi } from "vitest"
import { BRANDS } from "@/config/brands"
const email = vi.hoisted(()=>vi.fn())
vi.mock("@/lib/auth",()=>({requireRole: vi.fn()}))
vi.mock("@/lib/portal/paid-gate", () => ({ requirePaidPortal: async () => ({ userId: "user" }) }))
vi.mock("@/lib/portal",()=>({getMyCase:async()=>({id:"local-test",brand:"gln",client:{full_name:"Test",email:"test@example.test"}})}))
vi.mock("@/lib/activity",()=>({logActivity:vi.fn()}))
vi.mock("@/lib/email",()=>({sendEmail:email}))
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({
  from(){return this},select(){return this},eq(){return this},order(){return this},limit(){return this},maybeSingle(){return {data:null}}
})}))
it("routes requests to the brand team without a trainer account",async()=>{
  const {requestTrainingInstructor}=await import("@/app/portal/requirements/actions")
  expect(await requestTrainingInstructor()).toEqual({ok:true})
  expect(email).toHaveBeenCalledWith(expect.objectContaining({to:BRANDS.gln.supportEmail,subject:"Training request — Test"}))
})
