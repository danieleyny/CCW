import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { FACTS } from "@/content/facts"

/**
 * The guides, the checklist and the client forms once gave different answers to
 * the same four questions. These hold them to the one the rules give.
 */
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : /\.(tsx?|mdx)$/.test(entry.name) ? [path.join(dir, entry.name)] : []
  )
const pages = ["app/(marketing)", "content", "components/portal"].flatMap(walk).map((file) => ({ file, text: readFileSync(file, "utf8").replace(/\s+/g, " ") }))
const saying = (pattern: RegExp) => pages.filter(({ text }) => pattern.test(text)).map(({ file }) => file)

describe("the rules read the same everywhere", () => {
  it("household members sign from 18, not 21", () => {
    expect(saying(/21 or older (living|who lives?) (in|at)/i)).toEqual([])
    expect(FACTS.cohabitants.claim).toContain("18 or older")
  })
  it("some of a carry applicant's references can be family", () => {
    expect(saying(/They can't be relatives|no relatives/i)).toEqual([])
    expect(FACTS.references.claim).toContain("at least two can't be family")
  })
  it("nobody is told the social media list is required", () => {
    const mentions = pages.filter(({ text }) => /(three|3)-year (list of your )?social[ -]media/i.test(text))
    expect(mentions.filter(({ text }) => !/on hold/.test(text)).map(({ file }) => file)).toEqual([])
    expect(saying(/list of your social media accounts is part of/i)).toEqual([])
    expect(FACTS.socialMedia.claim).toContain("optional")
  })
  it("nobody is told to gather 24 documents", () => {
    expect(saying(/\b24[ -]documents?|two dozen/i)).toEqual([])
  })
})
