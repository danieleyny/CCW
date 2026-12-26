import Link from "next/link"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Note, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "Retired LEO Carry in NYC (LEOSA)",
  description:
    "How the federal Law Enforcement Officers Safety Act (LEOSA) works for qualified retired officers, and how it relates to a NYC gun license. Sourced.",
  path: "/retired-leo",
})

/** LEOSA (18 U.S.C. §926C) is federal and separate from a New York license. Whether one person qualifies is a legal question, so the page sends that to an attorney. */

const FAQS = [
  {
    q: "Can a retired police officer carry a concealed firearm under LEOSA?",
    a: "A qualified retired officer who meets the law's conditions (18 U.S.C. §926C) may carry a concealed firearm nationwide. The law has limits, and state rules about where you can't carry still matter. Whether you qualify is a legal question.",
  },
  {
    q: "What are the main LEOSA requirements for a retired officer?",
    a: "At least 10 years of service in total, or leaving because of a service-connected disability. Leaving in good standing. A current yearly firearms qualification. And carrying the required photo ID. Federal law sets the exact requirements.",
  },
  {
    q: "Is LEOSA the same as a NYC gun license?",
    a: "No. LEOSA is federal and separate from New York's licensing. A retired officer can still choose to apply for a New York license.",
  },
  {
    q: "Does LEOSA override New York's sensitive-location rules?",
    a: "It doesn't erase every state or local limit on where you can carry. How the two fit together can be complicated, so ask an attorney about specific places.",
  },
]

export default function RetiredLeoPage() {
  return (
    <GuidePage
      name="retired"
      title="Carrying as a retired officer"
      crumb={{ name: "Retired officers", path: "/retired-leo" }}
      answer={{
        big: "Two separate paths",
        sub: "A federal law called LEOSA, and a New York license.",
        facts: [
          ["LEOSA", "Federal, with its own conditions"],
          ["A New York license", "From the NYPD, a separate process"],
          ["Which one fits you", "A question for an attorney"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Having one doesn’t give you the other."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>The federal <strong>Law Enforcement Officers Safety Act (LEOSA)</strong> lets a qualified retired officer who meets its conditions carry a concealed firearm. It has limits, and state laws on where you can&apos;t carry still matter. It&apos;s <strong>federal, and separate from a New York license</strong>. Whether you qualify, and how it fits with New York&apos;s rules, is a legal question for an attorney.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-conditions",
          heading: "What LEOSA asks for",
          label: "What it asks",
          body: (
            <>
              <p>Congress sets these conditions. The main ones are:</p>
              <Cards
                items={[
                  {
                    title: "Your service",
                    body: "At least 10 years in law enforcement in total, or you left because of a service-connected disability.",
                  },
                  {
                    title: "How you left",
                    body: "In good standing.",
                  },
                  {
                    title: "Your shooting qualification",
                    body: "Current, and renewed every year.",
                  },
                  {
                    title: "Your ID",
                    body: "The photo identification the law describes, carried with you.",
                  },
                ]}
              />
              <Note>
                <p>This is general information, not legal advice. For your own situation, <Link href="/do-i-need-a-lawyer">talk to a New York attorney</Link>.</p>
              </Note>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The law, with its source",
          label: "The law",
          body: (
            <>
              <Rules facts={[FACTS.leosaRetired]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Thinking about a New York license as well? See where you stand.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Premises or carry?", href: "/premises-vs-carry" },
        { label: "Current government fees", href: "/fees" },
        { label: "Does my other permit count?", href: "/reciprocity" },
        { label: "Do I need a lawyer?", href: "/do-i-need-a-lawyer" },
      ]}
    />
  )
}
