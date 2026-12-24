import { describe, expect, it } from "vitest"
import { mark, search, type Faq } from "@/components/marketing/faq-search/match"

const faqs: Faq[] = [
  { q: "How much does a NYC gun license cost?", a: "The fee is paid to the government. You also pay for the course.", also: "price fee pay" },
  { q: "What documents do I need?", a: "Four notarized character references and a photo ID.", also: "papers" },
  { q: "How many character references do I need?", a: "Four.", also: "letters friends" },
  { q: "Can you promise I'll be approved?", a: "No. The NYPD decides after an interview.", also: "odds chance" },
]

describe("searching the questions", () => {
  it("shows everything for an empty box", () => expect(search(faqs, "  ")).toEqual([0, 1, 2, 3]))
  it("finds other words for the same thing, and the start of a word", () => {
    expect(search(faqs, "Price")).toEqual([0])
    expect(search(faqs, "doc")).toEqual([1])
    expect(search(faqs, "chances")).toEqual([3])
  })
  it("prefers the question over a mention in an answer", () => expect(search(faqs, "references")).toEqual([2]))
  it("looks in the answers when no question fits", () => expect(search(faqs, "interview")).toEqual([3]))
  it("reads whole sentences", () => expect(search(faqs, "how much does it cost?")).toEqual([0]))
  it("finds nothing for nonsense, and copes with symbols", () => {
    expect(search(faqs, "zebra")).toEqual([])
    expect(search(faqs, "(*[?")).toEqual([0, 1, 2, 3])
  })
  it("marks only the words that matched and loses no text", () => {
    const parts = mark("How many character references do I need?", "reference")
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(["references"])
    expect(parts.map((p) => p.text).join("")).toBe("How many character references do I need?")
  })
})
