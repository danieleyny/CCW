import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { NEXT_QUESTIONS, nextQuestions } from "@/content/next-questions"

/** Every { label, href } pair handed to the drawers anywhere on the site. */
const used = execSync('grep -rlE "<RelatedLinks|related=\\{" "app/(marketing)" components/marketing', { encoding: "utf8" })
  .trim()
  .split("\n")
  .flatMap((file) => {
    const source = readFileSync(file, "utf8")
    return [...source.matchAll(/(?:<RelatedLinks\s+links=|related=)\{\[([\s\S]*?)\]\}/g)].flatMap(([, list]) => [...list.matchAll(/href: "([^"]+)"/g)].map((m) => m[1]))
  })

describe("the drawers at the foot of a page", () => {
  it("has a question and an answer for every link in use", () => {
    expect(used.length).toBeGreaterThan(90)
    expect([...new Set(used)].filter((href) => !NEXT_QUESTIONS[href])).toEqual([])
  })
  it("drops repeats and fills the last place when the number is odd", () => {
    const list = nextQuestions([
      { label: "a", href: "/cost" },
      { label: "b", href: "/cost" },
      { label: "c", href: "/timeline" },
      { label: "d", href: "/contact" },
    ])
    expect(list.map((q) => q.href)).toEqual(["/cost", "/timeline", "/contact", "/faq"])
  })
  it("keeps the front of a drawer short enough to read at a glance", () => {
    for (const [href, q] of Object.entries(NEXT_QUESTIONS)) {
      expect(q.ask.length, href).toBeLessThanOrEqual(30)
      expect(q.short.length, href).toBeLessThanOrEqual(36)
      expect(q.answer.length, href).toBeLessThanOrEqual(150)
    }
  })
})
