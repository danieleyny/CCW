import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { checkPin, makePreviewCookie, validPreviewCookie } from "@/lib/yad-preview/access"

describe("private YAD preview access", () => {
  beforeEach(() => {
    vi.stubEnv("YAD_PREVIEW_PIN", "3141")
    vi.stubEnv("YAD_PREVIEW_SESSION_SECRET", "local-test-only-session-secret-at-least-32-characters")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("accepts only the configured four-digit PIN", () => {
    expect(checkPin("3141")).toBe(true)
    expect(checkPin("3142")).toBe(false)
    expect(checkPin("3141 ")).toBe(false)
    expect(checkPin("31410")).toBe(false)
  })

  it("accepts a signed session only before expiry and rejects tampering", () => {
    const now = 1_800_000_000_000
    const token = makePreviewCookie(now)!
    expect(validPreviewCookie(token, now)).toBe(true)
    expect(validPreviewCookie(token, now + 4 * 60 * 60 * 1000)).toBe(false)
    expect(validPreviewCookie(token + "x", now)).toBe(false)
    expect(validPreviewCookie("v1.9999999999.invalid", now)).toBe(false)
  })

  it("fails closed when secrets are missing", () => {
    vi.stubEnv("YAD_PREVIEW_SESSION_SECRET", "")
    expect(makePreviewCookie()).toBeNull()
    expect(validPreviewCookie("v1.9999999999.invalid")).toBe(false)
    vi.stubEnv("YAD_PREVIEW_PIN", "")
    expect(checkPin("3141")).toBe(false)
  })
})
