import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ clientFrom: vi.fn(), adminFrom: vi.fn(), remove: vi.fn(), insert: vi.fn(), update: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ userId: "user" }) }))
vi.mock("@/lib/portal/paid-gate", () => ({ requirePaidPortal: async () => ({ userId: "user" }) }))
vi.mock("@/lib/armed-guard/access", () => ({ guardCaseAccess: async () => ({ allowed: true }) }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.clientFrom }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.adminFrom, storage: { from: () => ({ remove: mocks.remove }) } }) }))
vi.mock("@/lib/files/enforce", () => ({ enforceUploadedFile: async () => "file.pdf", UploadRejected: class extends Error {} }))
vi.mock("@/lib/activity", () => ({ logActivity: async () => {} }))
vi.mock("@/lib/requirements/system-checks", () => ({ satisfySystemRequirement: async () => {} }))
vi.mock("@/lib/cases/advance", () => ({ maybeAdvanceStage: async () => {} }))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
import { recordDocument } from "@/app/portal/actions"

function query(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const method of ["select", "eq", "limit"]) chain[method] = () => chain
  chain.maybeSingle = async () => result
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(result))
  return chain
}

describe("applicant document upload sponsor boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.clientFrom.mockReturnValue(query({ data: { id: "case", client_id: "client" }, error: null }))
    mocks.adminFrom.mockReturnValue(query({ data: [], error: null }))
    mocks.remove.mockResolvedValue({ error: null })
  })
  const input = { documentId: "doc", caseId: "case", type: "carry_guard_company_form" as const, path: "clients/client/file.pdf", fileName: "file.pdf" }

  it("rejects a client attempting to submit directly as the sponsor", async () => {
    expect(await recordDocument({ ...input, reqCode: "SPN-01" })).toHaveProperty("error")
    expect(mocks.remove).toHaveBeenCalledWith([input.path])
  })
  it("rejects other sponsor-owned requirement codes too", async () => {
    mocks.adminFrom.mockReturnValue(query({ data: [{ id: "requirement" }], error: null }))
    expect(await recordDocument({ ...input, reqCode: "NEW-01" })).toHaveProperty("error")
    expect(mocks.remove).toHaveBeenCalledWith([input.path])
  })
  it("fails closed if the sponsor-ownership check fails", async () => {
    mocks.adminFrom.mockReturnValue(query({ data: null, error: { message: "database unavailable" } }))
    expect(await recordDocument({ ...input, reqCode: "NEW-01" })).toHaveProperty("error")
    expect(mocks.remove).toHaveBeenCalledWith([input.path])
  })
  it("keeps an uploaded employer copy pending and does not bind it to sponsor requirements", async () => {
    const docQuery: Record<string, unknown> = {}
    for (const method of ["select", "eq"]) docQuery[method] = () => docQuery
    docQuery.insert = (row: unknown) => { mocks.insert(row); return Promise.resolve({ error: null }) }
    docQuery.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ count: 0, error: null }))
    mocks.clientFrom.mockImplementation((table: string) => table === "documents" ? docQuery : query({ data: { id: "case", client_id: "client" }, error: null }))
    const filter: Record<string, unknown> = {}
    const reqQuery: Record<string, unknown> = {}
    reqQuery.select = () => reqQuery
    reqQuery.eq = (key: string, value: unknown) => { filter[key] = value; return reqQuery }
    reqQuery.neq = () => reqQuery
    reqQuery.update = (value: unknown) => { mocks.update(value); return reqQuery }
    reqQuery.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ data: filter["requirements.party"] === "applicant" ? [] : [{ id: "sponsor", req_code: "SPN-01" }], error: null }))
    mocks.adminFrom.mockReturnValue(reqQuery)
    await recordDocument(input)
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ type: input.type, status: "pending", req_code: null }))
    expect(filter["requirements.party"]).toBe("applicant")
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
