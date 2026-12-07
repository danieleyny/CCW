import { describe, expect, it } from "vitest"
import { ensureClientCaseForProfile } from "@/lib/onboarding"

function mockDb(rows: unknown[]) {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = []
  const db = {
    from(table: string) {
      const query: Record<string, unknown> = {}
      for (const method of ["select", "eq", "is", "order", "limit", "insert", "update"]) {
        query[method] = (...args: unknown[]) => {
          calls.push({ table, method, args })
          return query
        }
      }
      query.maybeSingle = async () => ({ data: rows.shift() ?? null, error: null })
      query.single = async () => ({ data: rows.shift() ?? null, error: null })
      query.then = (resolve: (value: unknown) => void) => resolve({ error: null })
      return query
    },
  }
  return { db, calls }
}

describe("signup lead isolation", () => {
  it("does not attach an email-matched lead and flags it for staff", async () => {
    const { db, calls } = mockDb([null, { id: "existing-lead" }, { id: "new-client" }, null, { id: "new-case" }])
    const result = await ensureClientCaseForProfile(db as never, {
      profileId: "new-profile", email: "test@example.com", fullName: "Test Person", brand: "gln",
    })
    expect(result).toEqual({ caseId: "new-case", clientId: "new-client" })
    expect(calls.some((call) => call.table === "clients" && call.method === "update")).toBe(false)
    expect(calls.some((call) => call.table === "tasks" && call.method === "insert" &&
      (call.args[0] as { title?: string }).title === "Review possible existing lead")).toBe(true)
  })

  it("uses an existing profile-linked record without claiming a lead", async () => {
    const { db, calls } = mockDb([{ id: "linked-client" }, { id: "linked-case" }])
    const result = await ensureClientCaseForProfile(db as never, {
      profileId: "existing-profile", email: "test@example.com", fullName: "Test Person", brand: "gln",
    })
    expect(result).toEqual({ caseId: "linked-case", clientId: "linked-client" })
    expect(calls.some((call) => call.method === "update" || call.method === "insert")).toBe(false)
  })
})
