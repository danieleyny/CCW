import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null } }),
    },
  }),
}))

vi.mock("@/config/brands", () => ({
  flBrandEnabled: () => false,
}))

import { proxy } from "@/proxy"

describe("signed-out portal redirects", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production")
  })

  it("preserves the task focus in the post-login destination", async () => {
    const response = await proxy(
      new NextRequest("https://gunlicensenyc.com/portal/concierge?focus=FAM-01")
    )
    const location = new URL(response.headers.get("location")!)

    expect(location.pathname).toBe("/auth/login")
    expect(location.searchParams.get("redirect")).toBe("/portal/concierge?focus=FAM-01")
  })

  it("preserves an existing portal tab in the post-login destination", async () => {
    const response = await proxy(
      new NextRequest("https://gunlicensenyc.com/portal/people?tab=references")
    )
    const location = new URL(response.headers.get("location")!)

    expect(location.searchParams.get("redirect")).toBe("/portal/people?tab=references")
  })
})
