import Link from "next/link"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "NYC Gun License for Non-Residents",
  description:
    "Don't live in NYC but work or run a business here? There's a separate track for non-residents and business owners — how it differs, and how we scope it.",
  path: "/non-resident-business",
  ogTitle: "NYC Gun License: Non-Residents & Business Owners · Gun License NYC",
})

/** There is no attorney-verified source for the Special Carry rules, so this page says what we do and sends rule questions to /resources and /contact. Don't add a requirement without a source in content/facts.ts. */

const FAQS = [
  {
    q: "Can I get a NYC gun license if I don't live in New York City?",
    a: "There's a separate track for people who live outside the five boroughs and have a real connection here, like a business, a job or property. It works differently from a resident's application, so talk it through before you gather paperwork.",
  },
  {
    q: "What's the difference between a premises license and a carry license?",
    a: "A premises license is tied to one place, and the handgun stays at that home or business. A carry license lets you carry it with you. They ask for different things and you can't swap one for the other.",
  },
  {
    q: "What is the Special Carry license?",
    a: "It's the track that comes up for people whose connection to the city is a business or work and not a home. The NYPD License Division and New York State set the rules. Read the official pages, or call us and we'll go through your setup.",
  },
  {
    q: "Do the training rules change if I'm not a NYC resident?",
    a: "For a carry license, the 18-hour course is a State rule, and your certificate has to be dated within six months of when you file. Where you live doesn't change that.",
  },
  {
    q: "Can you file the application for my business?",
    a: "No. You control the NYPD account and submit your own application. We prepare the documents, check them and guide you through each screen. We can't represent you before the License Division.",
  },
  {
    q: "How much does the non-resident track cost?",
    a: "We quote each one, because these cases vary more than a resident's. Tell us your situation and you'll get a flat price before you commit to anything.",
  },
]

export default function NonResidentBusinessPage() {
  return (
    <GuidePage
      name="business"
      title="Gun licenses if you don’t live in the city"
      crumb={{ name: "Non-residents and business owners", path: "/non-resident-business" }}
      answer={{
        big: "There’s a path for you",
        sub: "For people who work, own property or run a business here.",
        facts: [
          ["Keep it at your business", "A premises license"],
          ["Carry it with you", "A carry license"],
          ["What it costs", "A flat quote before you commit"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="It works differently from a resident’s application, so start with what you need it for."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>If you don&apos;t live in New York City but you work here, run a business here or own property here, there&apos;s a <strong>separate track for non-residents and business owners</strong>. Sort out two things first: which license you need, and how you&apos;ll show your connection to the city. The NYPD License Division and New York State set the rules, and they depend on your situation.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-choose",
          heading: "Which one fits you",
          label: "Which one",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "The gun stays at the shop",
                    body: "A premises license is tied to one address, like your business. You keep it there, and you can only transport it in limited ways. For a lot of owners, that's enough.",
                  },
                  {
                    title: "The gun goes with you",
                    body: "A carry license is for carrying it on you. It asks for more. If your reason is moving around the city for work, this is the one to talk about.",
                  },
                  {
                    title: "Special Carry",
                    body: "This track usually comes up when your tie to the city is a business and not a home. The License Division and the State set what it asks for.",
                  },
                  {
                    title: "Not sure?",
                    body: "Tell us where you live, where the business is and what you need. We'll tell you which track to look at.",
                  },
                ]}
              />
              <p>
                We won&apos;t paraphrase the Special Carry rules for you to plan around. Read them on the{" "}
                <Link href="/resources">official sources</Link>, or <Link href="/contact">tell us about your situation</Link>.
              </p>
            </>
          ),
        },
        {
          id: "article-us",
          heading: "How we help",
          label: "How we help",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "A checklist built around you",
                    body: "Where you live, where the business is, and what you need the license for.",
                  },
                  {
                    title: "One flat price, up front",
                    body: "These cases vary more than most, so we look at yours and quote it before you commit.",
                  },
                  {
                    title: "The papers and the dates",
                    body: "Business records, references, household statements and your training certificate, kept in the right order.",
                  },
                  {
                    title: "You stay in control",
                    body: "You keep your own NYPD account and submit your own application. We prepare it and guide you.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "What's the same for everyone",
          label: "The rules",
          body: (
            <>
              <Rules facts={[FACTS.age, FACTS.training, FACTS.trainingClock, FACTS.youFile]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Every one of these is a little different. Tell us about yours.", label: "Book a call", href: "/book" }}
      related={[
        { label: "Premises or carry?", href: "/premises-vs-carry" },
        { label: "What a NYC gun license requires", href: "/requirements" },
        { label: "What we charge", href: "/pricing" },
        { label: "Official sources and forms", href: "/resources" },
      ]}
    />
  )
}
