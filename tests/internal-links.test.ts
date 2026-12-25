import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const root = process.cwd()
const guides = readdirSync(join(root, "content/blog")).filter((file) => file.endsWith(".mdx"))
const boroughs = ["manhattan", "brooklyn", "queens", "bronx", "staten-island"]

const exists = (path: string) => {
  const clean = path.replace(/[#?].*$/, "").replace(/\/$/, "")
  if (clean === "") return true
  const guide = clean.match(/^\/blog\/([^/]+)$/)
  if (guide) return guides.includes(`${guide[1]}.mdx`)
  const borough = clean.match(/^\/gun-license\/([^/]+)$/)
  if (borough) return boroughs.includes(borough[1])
  return existsSync(join(root, "app/(marketing)", clean, "page.tsx"))
}

describe("links between our own pages", () => {
  it.each(guides)("%s only links to pages that exist", (file) => {
    const text = readFileSync(join(root, "content/blog", file), "utf8")
    const links = [...text.matchAll(/\]\((\/[^)\s]*)/g)].map((match) => match[1])
    expect(links.filter((link) => !exists(link))).toEqual([])
  })

  it("the glossary only links to pages that exist", () => {
    const text = readFileSync(join(root, "app/(marketing)/glossary/page.tsx"), "utf8")
    const links = [...text.matchAll(/path: "(\/[^"]*)"/g)].map((match) => match[1])
    expect(links.length).toBeGreaterThan(20)
    expect(links.filter((link) => !exists(link))).toEqual([])
  })
})
