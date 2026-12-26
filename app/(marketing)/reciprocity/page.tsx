import Link from "next/link"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Note, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "NYC Gun License Reciprocity",
  description:
    "Does New York honor an out-of-state carry permit, and does a NYC license work elsewhere? The honest, sourced answer — and where to confirm current rules.",
  path: "/reciprocity",
})

/** Coming in is sourced. Going out is that state's law, so there is deliberately no state-by-state list: we couldn't keep one current. */

const FAQS = [
  {
    q: "Does New York honor an out-of-state concealed carry permit?",
    a: "No. New York doesn't recognize carry permits from other states. To carry a handgun here, you generally need a valid New York license.",
  },
  {
    q: "I'm moving to NYC with a permit from another state. Can I carry?",
    a: "Not on that permit. Once you live here, you apply for a New York license through the NYPD License Division like any other applicant. Until you have it, don't rely on your old permit.",
  },
  {
    q: "Will my NYC license let me carry in other states?",
    a: "Each state decides that for itself. Some recognize a New York license and many don't, and it can change. Confirm the current rule for the state you're visiting before you travel.",
  },
  {
    q: "How do I keep up with changes?",
    a: "Check the official site of the state you're going to before each trip. Don't rely on a saved list.",
  },
]

export default function ReciprocityPage() {
  return (
    <GuidePage
      name="reciprocity"
      title="Does my permit from another state count?"
      crumb={{ name: "Reciprocity", path: "/reciprocity" }}
      answer={{
        big: "Not in New York",
        sub: "No permit from any other state lets you carry here.",
        facts: [
          ["Your other state's permit", "Doesn't work here"],
          ["A New York license elsewhere", "That state decides"],
          ["Moving to the city", "You apply like anyone else"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Two questions get mixed up here, and they have different answers."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer><strong>New York doesn&apos;t recognize carry permits from other states.</strong> To carry a handgun here, you generally need a valid New York license. Going the other way, whether another state honors a New York license is up to that state&apos;s law. The only safe answer is to check the state you&apos;re going to, each time you go.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-ways",
          heading: "Coming in and going out",
          label: "Coming and going",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Visiting New York",
                    body: "Don't rely on your permit from home. It doesn't let you carry here.",
                  },
                  {
                    title: "Moving to New York City",
                    body: "You apply to the NYPD License Division like everyone else. Your old permit doesn't carry over while you wait.",
                  },
                  {
                    title: "Leaving with a New York license",
                    body: "Some states honor it and many don't. Check that state's official site before every trip.",
                  },
                  {
                    title: "Why we don't publish a list",
                    body: "These rules change with new laws and court decisions. An old list is worse than no list.",
                  },
                ]}
              />
              <Note>
                <p>If a specific trip or something in your past makes this complicated, that&apos;s a question for <Link href="/do-i-need-a-lawyer">a New York attorney</Link>.</p>
              </Note>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The rule, with its source",
          label: "The rule",
          body: (
            <>
              <Rules facts={[FACTS.noReciprocity]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Living here now? See if you qualify for a New York license.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "I don't live in the city", href: "/non-resident-business" },
        { label: "Premises or carry?", href: "/premises-vs-carry" },
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "Official sources and forms", href: "/resources" },
      ]}
    />
  )
}
