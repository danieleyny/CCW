import { describe, expect, it } from "vitest"
import rules from "./fixtures/checklist-rules.json"
import { SLOTS } from "@/components/marketing/checklist/slots"
import { checklistFor, itemsIn, type You } from "@/lib/checklist"
import { checklistEmail } from "@/lib/subscribe"

const EVERYONE: You[] = (["resident", "business", "non_resident"] as const).flatMap((track) => [true, false].map((adults) => ({ track, adults })))
const codes = (you: You, registry = rules) => itemsIn(checklistFor(registry, you)).map((item) => item.code)

describe("the free checklist", () => {
  it("lists 19 things for someone in the city, and 21 for someone outside it", () => {
    expect(codes({ track: "resident", adults: false })).toHaveLength(19)
    expect(codes({ track: "business", adults: true })).toHaveLength(19)
    expect(codes({ track: "non_resident", adults: false })).toHaveLength(21)
  })

  it("asks for the right form about who lives at home", () => {
    expect(codes({ track: "resident", adults: false })).toContain("COH-02")
    expect(codes({ track: "resident", adults: false })).not.toContain("COH-01")
    expect(codes({ track: "resident", adults: true })).toContain("COH-01")
    expect(codes({ track: "resident", adults: true })).not.toContain("COH-02")
  })

  it("only asks for a county license outside the city, and never asks those people for a city address", () => {
    expect(codes({ track: "non_resident", adults: false })).toContain("SPC-01")
    expect(codes({ track: "resident", adults: false })).not.toContain("SPC-01")
    for (const you of EVERYONE) expect(codes(you)).not.toContain("ELG-02")
  })

  it("shows every rule that applies, or explains it in words on the page", () => {
    for (const you of EVERYONE) expect(checklistFor(rules, you).map((group) => group.title)).not.toContain("Also needed")
  })

  it("still shows a rule added later, under its official title", () => {
    const added = { ...rules[0], reqCode: "NEW-01", title: "A new form", triggerCond: "always", jurisdiction: "nyc" }
    const last = checklistFor([...rules, added], { track: "resident", adults: false }).at(-1)!
    expect(last.title).toBe("Also needed")
    expect(last.items.map((item) => item.name)).toEqual(["A new form"])
  })

  it("drops an item when its rule goes away", () => {
    expect(codes({ track: "resident", adults: false }, rules.filter((rule) => rule.reqCode !== "LON-01"))).not.toContain("LON-01")
  })

  it("shows the whole list even when the rules can't be read", () => {
    for (const you of EVERYONE) expect(codes(you, [])).toEqual(codes(you))
  })

  it("has a slot of its own in the case for everything", () => {
    for (const you of EVERYONE) {
      const slots = itemsIn(checklistFor(rules, you)).map((item) => item.slot!)
      expect(new Set(slots).size).toBe(slots.length)
      for (const slot of slots) expect(SLOTS[slot], slot).toBeDefined()
    }
  })
})

describe("the email of the list", () => {
  const groups = checklistFor(rules, { track: "resident", adults: true })
  const { html, text } = checklistEmail(groups, ["IDN-01", "PHO-01", "not-a-code"], "https://gunlicensenyc.com/checklist", "https://gunlicensenyc.com/u", "gln")

  it("holds every item, with what they already have marked", () => {
    for (const item of itemsIn(groups)) {
      expect(html).toContain(item.name)
      expect(text).toContain(item.name)
    }
    expect(text).toContain("You have 2 of the 19 things on your list.")
    expect(text).toContain("[x] Photo ID")
    expect(text).toContain("[ ] Social Security card")
    expect(html.match(/&#9745;/g)).toHaveLength(2)
  })

  it("links back to the page and lets them unsubscribe", () => {
    expect(html).toContain('href="https://gunlicensenyc.com/checklist"')
    expect(html).toContain('href="https://gunlicensenyc.com/u"')
  })
})
