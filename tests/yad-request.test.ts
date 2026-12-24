import { beforeEach, describe, expect, it, vi } from "vitest"
import { yadClassKey, yadPriceCents, yadPriceLabel, type YadChoice } from "@/content/training/yad"
import { PARTNER_LEAD_SCHEMA, partnerIntroduction, partnerLeadValues } from "@/lib/training/partner-lead"

const { store, authorized, emails } = vi.hoisted(() => ({
  store: { recent: null as null | { id: string }, fail: false, writes: [] as { kind: string; row: Record<string, unknown> }[] },
  authorized: { value: true },
  emails: [] as { to: string; subject: string; text?: string; replyTo?: string }[],
}))

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }) }) }))
vi.mock("@/lib/yad-preview/access", () => ({ YAD_COOKIE: "gln_yad_preview", validPreviewCookie: () => authorized.value }))
vi.mock("@/lib/email", () => ({ sendEmail: async (input: (typeof emails)[number]) => { emails.push(input); return { skipped: true } } }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const error = store.fail ? { code: "XX000" } : null
      const query: Record<string, unknown> = {}
      for (const step of ["select", "eq", "gte", "order", "limit"]) query[step] = () => query
      query.maybeSingle = async () => ({ data: store.recent, error })
      query.insert = async (row: Record<string, unknown>) => { store.writes.push({ kind: "insert", row }); return { error } }
      query.update = (row: Record<string, unknown>) => ({ eq: async () => { store.writes.push({ kind: "update", row }); return { error } } })
      return query
    },
  }),
}))

import { POST } from "@/app/yad/request/route"
import { NextRequest } from "next/server"

const answers = {
  place: "nyc", lives: "in", need: "first", group: "2", location: "fidi", address: null,
  name: "Alex Morgan", email: "Alex@Example.test", mobile: "(212) 555-0148", consent: true,
}
const home = { line1: "120 Broadway", line2: "4B", city: "New York", state: "NY", zip: "10271" }
let visitor = 0
function send(body: unknown, origin = "https://gunlicensenyc.com") {
  return POST(new NextRequest("https://gunlicensenyc.com/yad/request", {
    method: "POST",
    headers: { origin, "x-forwarded-for": `198.51.100.${++visitor}` },
    body: JSON.stringify(body),
  }))
}

beforeEach(() => {
  Object.assign(store, { recent: null, fail: false, writes: [] })
  authorized.value = true
  emails.length = 0
})

describe("YAD classes and prices", () => {
  const rows: [YadChoice["place"], YadChoice["lives"], YadChoice["need"], string, (number | null)[]][] = [
    ["nyc", "in", "first", "nyc_first_resident", [59900, 49900, 44900, null]],
    ["nyc", "out", "first", "nyc_first_nonresident", [59900, 49900, 44900, null]],
    ["nyc", "out", "renew", "nyc_renewal", [24900]],
    ["nj", "in", "first", "nj_first_resident", [34900, 29900, 24900, null]],
    ["nj", "out", "first", "nj_first_nonresident", [34900, 29900, 24900, null]],
    ["nj", "in", "renew", "nj_renewal", [24900]],
    ["both", "nj", "first", "dual_state", [69900, 64900, 59900, null]],
    ["both", "out", "renew", "dual_renewal", [24900]],
    ["nj", "in", "unsure", "not_sure", [null]],
  ]
  it.each(rows)("%s, lives %s, %s is %s", (place, lives, need, key, prices) => {
    expect(yadClassKey({ place, lives, need, group: null })).toBe(key)
    const groups = need === "first" ? (["1", "2", "3-4", "5+"] as const) : [null]
    expect(groups.map((group) => yadPriceCents(place, need, group))).toEqual(prices)
  })
  it("words each price plainly", () => {
    expect(yadPriceLabel("nyc_first_resident", "1", 59900)).toBe("$599")
    expect(yadPriceLabel("nyc_first_resident", "3-4", 44900)).toBe("$449 each")
    expect(yadPriceLabel("nyc_first_resident", "5+", null)).toBe("YAD will quote")
    expect(yadPriceLabel("dual_renewal", null, 24900)).toBe("$249 for each state")
  })
})

describe("what the server accepts", () => {
  const ok = (change: Record<string, unknown>) => PARTNER_LEAD_SCHEMA.safeParse({ ...answers, ...change }).success
  it("accepts a full request", () => expect(ok({})).toBe(true))
  it.each([
    ["a renewal for a group", { need: "renew", group: "5+" }],
    ["a class with no group", { group: null }],
    ["a both-states answer for one state", { lives: "nj" }],
    ["a home visit with no address", { location: "yours" }],
    ["a home visit with a bad ZIP", { location: "yours", address: { ...home, zip: "1027" } }],
    ["no permission", { consent: false }],
    ["a bad email", { email: "alex@" }],
    ["a short number", { mobile: "555-0148" }],
    ["a line break in the name", { name: "Alex\nBcc: everyone" }],
  ])("rejects %s", (_, change) => expect(ok(change)).toBe(false))
  it("drops an address nobody is travelling to", () => {
    const values = partnerLeadValues(PARTNER_LEAD_SCHEMA.parse({ ...answers, address: home }))
    expect([values.address_line1, values.zip]).toEqual([null, null])
  })
})

describe("POST /yad/request", () => {
  it("saves the server's class and price, not the browser's, and tells the team", async () => {
    const response = await send({ ...answers, price_cents: 1, class_key: "nj_renewal" })
    expect(response.status).toBe(200)
    expect(store.writes).toHaveLength(1)
    expect(store.writes[0]).toMatchObject({
      kind: "insert",
      row: { class_key: "nyc_first_resident", price_cents: 49900, email: "alex@example.test", partner: "yad", is_test: false },
    })
    expect(emails).toHaveLength(2)
    expect(emails[0].subject).toBe("YAD request: NYC carry class, resident, Two of us, Manhattan, Financial District, Alex Morgan")
    expect(emails[0].text).toContain("(212) 555-0148")
    expect(emails[0].replyTo).toBe("alex@example.test")
    // The client is told what happens next, and nothing goes to YAD on its own.
    expect(emails[1].to).toBe("alex@example.test")
    expect(emails[1].text).toContain("$499 each")
    expect(emails[1].text).toMatch(/pay YAD directly/)
    expect(emails.some((email) => /yadtactical/i.test(email.to))).toBe(false)
  })
  it("includes the address for a home visit", async () => {
    await send({ ...answers, location: "yours", address: home })
    expect(store.writes[0].row).toMatchObject({ address_line1: "120 Broadway", zip: "10271" })
    expect(emails[0].text).toContain("120 Broadway, 4B, New York, NY 10271")
  })
  it("updates a repeat instead of adding another", async () => {
    store.recent = { id: "earlier" }
    await send(answers)
    expect(store.writes.map((write) => write.kind)).toEqual(["update"])
    expect(store.writes[0].row).not.toHaveProperty("status")
    expect(emails).toHaveLength(1)
    expect(emails[0].subject).toContain("request updated")
  })
  it("says so when the save fails, and sends nothing", async () => {
    store.fail = true
    expect((await send(answers)).status).toBe(500)
    expect(emails).toHaveLength(0)
  })
  it("keeps nothing from a bot", async () => {
    expect((await send({ ...answers, website: "https://spam.example" })).status).toBe(200)
    expect(store.writes).toHaveLength(0)
  })
  it("needs our own site, but no PIN now that the page is public", async () => {
    authorized.value = false
    expect((await send(answers, "https://elsewhere.example")).status).toBe(403)
    expect(store.writes).toHaveLength(0)
    expect((await send(answers)).status).toBe(200)
  })
  it("goes back behind the PIN, as tests and team-only, when the switch is off", async () => {
    vi.resetModules()
    vi.doMock("@/content/training/yad", async (original) => ({ ...(await original<object>()), YAD_LIVE: false }))
    const { POST: closed } = await import("@/app/yad/request/route")
    const attempt = () => closed(new NextRequest("https://gunlicensenyc.com/yad/request", {
      method: "POST",
      headers: { origin: "https://gunlicensenyc.com", "x-forwarded-for": `198.51.100.${++visitor}` },
      body: JSON.stringify(answers),
    }))
    authorized.value = false
    expect((await attempt()).status).toBe(401)
    expect(store.writes).toHaveLength(0)
    authorized.value = true
    expect((await attempt()).status).toBe(200)
    expect(store.writes[0].row.is_test).toBe(true)
    expect(emails.map((email) => email.subject.startsWith("[TEST]"))).toEqual([true])
    vi.doUnmock("@/content/training/yad")
  })
})

it("writes an introduction that names the client and no one at YAD", () => {
  const values = partnerLeadValues(PARTNER_LEAD_SCHEMA.parse({ ...answers, location: "yours", address: home }))
  const { subject, body } = partnerIntroduction(values)
  expect(subject).toBe("New client for YAD: Alex Morgan")
  expect(body).toContain("Address: 120 Broadway, 4B, New York, NY 10271")
  expect(body).toContain("$499 each")
  expect(body).toMatch(/pay you directly/)
})
