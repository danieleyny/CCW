import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ clientFrom: vi.fn(), adminFrom: vi.fn(), remove: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ userId: "user" }) }))
vi.mock("@/lib/armed-guard/access", () => ({ guardCaseAccess: async () => ({ allowed: true }) }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.clientFrom }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.adminFrom, storage: { from: () => ({ remove: mocks.remove }) } }) }))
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
})
