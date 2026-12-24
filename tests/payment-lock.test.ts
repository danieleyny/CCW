/**
 * Pay first: until the service fee is in, an applicant sees the payment page and
 * the choices that lead to it, and nothing else in the portal.
 */
import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { isPortalOpen, lockedRedirect } from "@/lib/portal/payment-lock"

const unpaid = { paid: false, sponsored: false, attorneyReview: false, stage: "lead" as const }

describe("who is let in", () => {
  it("keeps an unpaid applicant out, even after answering the intake questions", () => {
    expect(isPortalOpen(unpaid)).toBe(false)
    expect(isPortalOpen({ ...unpaid, stage: "eligibility_screened" })).toBe(false)
  })
  it("lets in anyone who paid, is covered by an employer, or can't be charged yet", () => {
    expect(isPortalOpen({ ...unpaid, paid: true })).toBe(true)
    expect(isPortalOpen({ ...unpaid, sponsored: true })).toBe(true)
    expect(isPortalOpen({ ...unpaid, attorneyReview: true })).toBe(true)
  })
  it("never shuts out a case that staff marked as paid or that is already under way", () => {
    for (const stage of ["signed_up_paid", "document_collection", "filed", "licensed"] as const) expect(isPortalOpen({ ...unpaid, stage })).toBe(true)
  })
})

describe("where a locked applicant goes", () => {
  it("sends every portal page to payment", () => {
    for (const path of ["/portal", "/portal/checklist", "/portal/documents", "/portal/people", "/portal/messages", "/portal/profile", "/portal/privacy", "/portal/intake", "/portal/enrollment-notes"]) {
      expect(lockedRedirect(path, "concealed_carry")).toBe("/portal/enroll")
    }
  })
  it("leaves the payment page and the steps before it alone, so nothing loops", () => {
    for (const path of ["/portal/enroll", "/portal/choose-path", "/portal/license-path", "/portal/payments", "/portal/armed-guard"]) {
      expect(lockedRedirect(path, "concealed_carry")).toBeNull()
    }
  })
  it("asks for the license type before the payment", () => {
    expect(lockedRedirect("/portal", null)).toBe("/portal/license-path")
    expect(lockedRedirect("/portal/enroll", null)).toBe("/portal/license-path")
    expect(lockedRedirect("/portal/license-path", null)).toBeNull()
  })
})

/** The files an unpaid applicant may use. Anything new is locked unless it is added here. */
const OPEN = new Set([
  "app/portal/enroll/page.tsx",
  "app/portal/enroll/actions.ts",
  "app/portal/choose-path/page.tsx",
  "app/portal/choose-path/actions.ts",
  "app/portal/license-path/page.tsx",
  "app/portal/license-path/actions.ts",
  "app/portal/payments/page.tsx",
  "app/portal/payments/actions.ts",
  "app/portal/armed-guard/page.tsx", // its own checkout and lock
  "app/portal/armed-guard/actions.ts",
  "app/portal/privacy/actions.ts", // a request about their own data
  "app/portal/profile/actions.ts", // their own name and password
  "app/portal/upgrade/actions.ts", // needs a paid package already
  "app/portal/upgrade/done/page.tsx", // a thank-you note, no case data
  "app/portal/marketplace/page.tsx", // only redirects home
])

it("checks payment in every other portal page, action and download", () => {
  const files = (readdirSync("app/portal", { recursive: true }) as string[])
    .map((file) => `app/portal/${file.replaceAll("\\", "/")}`)
    .filter((file) => /(page\.tsx|route\.ts|actions\.ts)$/.test(file))
  expect(files.length).toBeGreaterThan(40)
  for (const file of files.filter((file) => !OPEN.has(file))) {
    const code = readFileSync(file, "utf8")
    // Every exported action checks for itself; license/actions.ts shares one helper that does.
    const parts = file.endsWith("actions.ts") ? code.split(/^(?=export async function)/m).slice(1) : [code]
    for (const part of parts) {
      const name = `${file} ${part.match(/function (\w+)/)?.[1] ?? ""}`
      expect(`${name}: ${/(requirePaidPortal|authorizeCaseActor|updateDos)\(/.test(part)}`).toBe(`${name}: true`)
    }
  }
})
