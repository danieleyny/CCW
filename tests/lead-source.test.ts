import { describe, expect, it } from "vitest"
import { canStartOn, credited, describeFound, DIRECT, nextFound, parseFound, readTouch } from "@/lib/lead-source"

const now = new Date("2026-12-26T15:00:00Z")
const visit = (path: string, referrer: string | null = null) => readTouch(new URL(path, "https://gunlicensenyc.com"), referrer, now)

describe("how people found us", () => {
  it.each([
    ["/cost", "https://www.google.com/", "Google search"],
    ["/", "https://www.google.co.uk/", "Google search"],
    ["/", "android-app://com.google.android.googlequicksearchbox/", "Google search"],
    ["/", "https://www.bing.com/", "Bing search"],
    ["/", "https://duckduckgo.com/", "DuckDuckGo search"],
    ["/?utm_source=chatgpt.com", null, "ChatGPT"],
    ["/", "https://gemini.google.com/", "Gemini"],
    ["/", "https://l.instagram.com/", "Instagram"],
    ["/?fbclid=abc", null, "Facebook or Instagram"],
    ["/", "https://mail.google.com/", "Email"],
    ["/", "android-app://com.google.android.gm/", "Email"],
    ["/?gclid=abc", "https://www.google.com/", "Google ad"],
    ["/?utm_source=facebook&utm_medium=paid_social", null, "Facebook ad"],
    ["/?utm_source=google&utm_medium=cpc", null, "Google ad"],
    ["/?utm_source=gbp&utm_medium=organic", "https://www.google.com/", "Google Business Profile"],
    ["/yad?utm_source=range%20flyer", null, "range flyer"],
    ["/", "https://www.somerange.com/partners?x=1", "somerange.com"],
    ["/", null, DIRECT],
  ])("%s from %s is %s", (path, referrer, through) => {
    expect(visit(path, referrer)?.through).toBe(through)
  })

  it("keeps the campaign and first page, and nothing that identifies anyone", () => {
    const seen = visit("/cost?utm_source=instagram&utm_campaign=Spring%20launch&gclid=SECRET&email=a@b.com", "https://l.instagram.com/?u=private")
    expect(seen).toEqual({ through: "Google ad", campaign: "Spring launch", page: "/cost", day: "2026-12-26" })
    expect(JSON.stringify(seen)).not.toMatch(/SECRET|private|a@b/)
  })

  it("ignores moving around our own site and coming back from paying or signing in", () => {
    for (const from of ["https://gunlicensenyc.com/pricing", "https://www.gunlicensenyc.com/", "https://checkout.stripe.com/", "https://accounts.google.com/", "https://abc.supabase.co/"]) {
      expect(visit("/", from), from).toBeNull()
    }
  })

  it("gives the first source the credit, and remembers the latest", () => {
    const first = nextFound(null, visit("/cost", "https://www.google.com/"))
    expect(nextFound(first, visit("/"))).toBeNull()
    const both = parseFound(nextFound(first, visit("/faq", "https://l.instagram.com/")))!
    expect([both.first.through, both.last.through]).toEqual(["Google search", "Instagram"])
    expect(describeFound(both)).toBe("Google search, first page /cost")
  })

  it("credits the first real source when the first visit told us nothing", () => {
    const later = parseFound(nextFound(nextFound(null, visit("/")), visit("/faq", "https://www.google.com/")))!
    expect(credited(later).through).toBe("Google search")
  })

  it("treats the cookie as untrusted", () => {
    for (const raw of ["", "nope", "{}", '{"first":1}', "x".repeat(5000)]) expect(parseFound(raw)).toBeNull()
    const touch = { through: "<script>hi</script>", campaign: "<b>", page: "//evil.com/<x>", day: "2026-12-26" }
    const read = parseFound(JSON.stringify({ first: touch, last: touch }))!
    expect(JSON.stringify(read)).not.toMatch(/[<>]/)
    expect(read.first.page).toBe("/")
  })

  it("starts on public pages only", () => {
    for (const path of ["/", "/cost", "/contact", "/gun-license/bronx", "/yad", "/auth/sign-up", "/reciprocity"]) expect(canStartOn(path), path).toBe(true)
    for (const path of ["/r/token", "/c/token", "/g/token", "/portal", "/admin/cases", "/auth/login", "/api/subscribe", "/robots.txt", "/invite/x"]) expect(canStartOn(path), path).toBe(false)
  })
})
