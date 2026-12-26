import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules, Stages } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "NYC Gun License Renewal",
  description:
    "A NYC carry license runs a three-year term, with State recertification on a set schedule. What renewal involves, and how not to miss the date.",
  path: "/renewal",
})

/** Renewal. No filing window, lapse consequence or renewal fee is stated, because none has a source in content/facts.ts. Add the source there first. */

const FAQS = [
  {
    q: "How often does a NYC gun license need to be renewed?",
    a: "A NYC carry license lasts three years. New York State also has you recertify on its own schedule, through the State Police. Those are two different dates, and both matter.",
  },
  {
    q: "What's the difference between renewal and recertification?",
    a: "Renewal is for your city license, and the NYPD handles it. Recertification is a State requirement, and the State Police handles it. Doing one doesn't do the other.",
  },
  {
    q: "How is renewal different from a first application?",
    a: "You don't need new character references. For a carry license, you need a certificate for two hours of live fire from the last six months. You also need to update anything that's changed, like your address, your household or something you have to disclose.",
  },
  {
    q: "What if I miss the date?",
    a: "Try not to find out. Fixing a license that has run out is much harder than renewing one. If your date is close and you're unsure where you stand, contact us now, or ask a New York attorney.",
  },
  {
    q: "Do the storage rules still apply between renewals?",
    a: "Yes. New York's safe-storage rules apply the whole time you're licensed.",
  },
  {
    q: "Can you remind me when my renewal is due?",
    a: "Yes, if you're a client. Both dates are in your portal and we contact you ahead of them. You still file it yourself.",
  },
]

export default function RenewalPage() {
  return (
    <GuidePage
      name="renewal"
      title="NYC gun license renewal"
      crumb={{ name: "Renewal", path: "/renewal" }}
      answer={{
        big: "Every three years",
        sub: "And the State has a separate date of its own.",
        facts: [
          ["Your city license", "Renewed with the NYPD"],
          ["State recertification", "Done with the State Police"],
          ["Renewing carry", "Two hours of live fire first"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Doing one doesn’t do the other. That’s the mistake people make."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A NYC carry license lasts <strong>three years</strong>, and then you renew it with the NYPD. Separately, <strong>New York State has you recertify on its own schedule</strong> through the State Police. They have different dates, and one doesn&apos;t cover the other. A renewal asks for less than your first application, but you still have to start before the date.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-changes",
          heading: "What's different this time",
          label: "What’s different",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "No new references",
                    body: "Renewals don't ask for character references again.",
                  },
                  {
                    title: "A fresh range certificate",
                    body: "To renew a carry license, you need two hours of live fire dated within six months. Book it as your date gets close, not a year ahead.",
                  },
                  {
                    title: "Your life has changed",
                    body: "Three years is long enough to move, change jobs, get a roommate or have something new to disclose. Check each answer again instead of copying the old ones.",
                  },
                  {
                    title: "It still isn't automatic",
                    body: "The NYPD reviews your renewal and makes the decision, just like the first time.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-order",
          heading: "A calm way to do it",
          label: "What order",
          body: (
            <>
              <Stages
                items={[
                  {
                    title: "Find both of your dates",
                    when: "Today",
                    body: "The end of your license, and your State recertification. Put them both in your calendar.",
                  },
                  {
                    title: "Write down what's changed",
                    when: "A few months ahead",
                    body: "New address, new job, new people at home, anything that has to be disclosed.",
                  },
                  {
                    title: "Book your live fire",
                    when: "Inside the last six months",
                    body: "Two hours with an instructor, for a carry license.",
                  },
                  {
                    title: "File, then recertify",
                    when: "Before each date",
                    body: "You renew through the NYPD and recertify with the State Police. They're two separate steps.",
                  },
                ]}
              />
              <p>
                If you&apos;re our client, both dates are in your portal and we remind you before they come up.
              </p>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The rules, with sources",
          label: "The rules",
          body: (
            <>
              <Rules facts={[FACTS.term, FACTS.recertification, FACTS.renewalPapers, FACTS.storage]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Tell us your date and we’ll help you plan backward from it.", label: "Book a call", href: "/book" }}
      related={[
        { label: "How the process works", href: "/how-it-works" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "Classes near you", href: "/instructors" },
        { label: "Official sources and forms", href: "/resources" },
      ]}
    />
  )
}
