import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }))
import { sendEmail } from "@/lib/email"
import { inviteSafeguard } from "@/lib/safeguard/invite"

describe("safeguard invitation persistence", () => {
  it.each([true, false])("does not email an unusable link when saving fails (existing: %s)", async (existing) => {
    const query = {
      select() { return this },
      eq() { return this },
      order() { return this },
      limit() { return this },
      maybeSingle: async () => ({ data: existing ? { id: "invite" } : null }),
      update() { return this },
      insert: async () => ({ error: { code: "TEST" } }),
      then(resolve: (value: unknown) => void) { resolve({ error: { code: "TEST" } }) },
    }
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(await inviteSafeguard({ from: () => query } as never, "case", "person@example.test")).toBeNull()
      expect(sendEmail).not.toHaveBeenCalled()
    } finally {
      errorLog.mockRestore()
    }
  })
})
