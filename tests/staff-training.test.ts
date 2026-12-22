import {expect,it} from "vitest"
import {staffTraining,trainingDates} from "@/lib/training/record"
it("uses the intake six-month window across years",()=>{
 expect(trainingDates("2026-09-15").p_expiry).toBe("2027-03-15")
})
it("allows scheduling but not future completions",()=>{
 const record={caseId:crypto.randomUUID(),date:"2099-01-01",school:"School",certificate:crypto.randomUUID()}
 expect(staffTraining.safeParse({...record,mode:"complete"}).success).toBe(false)
 expect(staffTraining.safeParse({...record,mode:"schedule"}).success).toBe(true)
 expect(staffTraining.safeParse({...record,date:"2025-02-29",mode:"complete"}).success).toBe(false)
})
