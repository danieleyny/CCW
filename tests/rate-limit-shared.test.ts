import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }))

import { rateLimit } from "@/lib/rate-limit"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe("production rate limiting", () => {
  it("uses a shared bucket without storing the raw identifier", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("CRON_SECRET", "unit-test-only-secret")
    mocks.rpc.mockResolvedValueOnce({ data: true, error: null })
    expect(await rateLimit("login:email:person@example.test", 8, 60_000)).toBe(true)
    const [name, args] = mocks.rpc.mock.calls[0]!
    expect(name).toBe("consume_security_rate_limit")
    expect(args.p_key_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(args)).not.toContain("person@example.test")
  })

  it("fails closed when the shared store is unavailable", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("CRON_SECRET", "unit-test-only-secret")
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "unavailable" } })
    expect(await rateLimit("login:ip:synthetic", 8)).toBe(false)
  })
})
