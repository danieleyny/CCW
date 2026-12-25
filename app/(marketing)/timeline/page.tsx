import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { FullAnswer, Cards, Rules, Stages } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "How Long Does a NYC Gun License Take?",
  description:
    "Roughly six months from a complete submission to a decision — what happens in each stage, what actually causes delays, and the parts you can control.",
  path: "/timeline",
  hreflang: "/timeline",
})

/**
 * Timeline is the second-most-asked question after cost, and the one where a
 * marketing site is most tempted to lie. Every duration here traces to
 * FACTS.timeline; nothing on this page suggests the wait can be shortened,
 * because it can't be (FACTS.discretion).
 */

const STAGES = [
  {
    title: "Getting your file ready",
    when: "Weeks, and it's the part you control",
    body: "Nothing starts until your application is complete. This is where the 18 hours of training, four notarized references, statements from the adults in your home, and the rest of the paperwork come together. Most people lose more time here than anywhere else — and it's the only stretch where moving faster is up to you.",
  },
  {
    title: "It gets filed",
    when: "One day",
    body: "You file your own application with the NYPD and pay the fees directly. Full Concierge prepares, checks, organizes, and guides you through the portal, but you keep control of the account and submit. We don't represent you before the License Division.",
  },
  {
    title: "Interview and fingerprinting",
    when: "Scheduled by the License Division",
    body: "The NYPD brings you in to go through your application in person and takes your prints. Your prints then go to New York State and the FBI.",
  },
  {
    title: "Background and character investigation",
    when: "The long middle",
    body: "This is the bulk of the six months. An investigator runs your criminal history, contacts your references, and looks at the picture your application paints. There's no queue you can see and no status bar. It takes what it takes.",
  },
  {
    title: "The decision letter",
    when: "The end of the road",
    body: "The License Division writes to you with its decision. If something is missing or unclear, expect a request for more information first — which pauses the clock until you answer.",
  },
]

const DELAYS = [
  {
    title: "An incomplete package",
    body: "The single biggest cause of delay. A missing signature, an unnotarized reference, an unanswered question — each one buys a letter from the License Division and weeks of waiting for your reply. The six months only starts counting from a complete submission.",
  },
  {
    title: "Your training certificate aging out",
    body: "Your certificate has to be dated within six months of filing. People finish the 18 hours early, then spend months chasing references — and the certificate goes stale before the package is ready. Then it's 18 hours again. Take the course when the rest of your file is close to done, not before.",
  },
  {
    title: "Chasing your references",
    body: "Four people have to sit down, fill out a form, and get it notarized. They're doing you a favor and they have their own lives. Ask early, ask people who'll actually follow through, and make the notary part easy for them.",
  },
  {
    title: "Everyone at home",
    body: "Every adult living in your home has to sign a notarized statement. One roommate who travels for work can hold up an entire application. Find out who needs to sign before you start.",
  },
]

const FAQS = [
  {
    q: "How long does a NYC gun license take?",
    a: "Roughly six months is typical from a complete submission to the decision letter. That covers the in-person interview, fingerprinting, the FBI background check, and the character investigation. The clock starts when your application is complete — not when you decide to apply.",
  },
  {
    q: "Can anyone make the NYPD go faster?",
    a: "No. The NYPD License Division keeps full investigative discretion over both the decision and the pace of it. Anyone who tells you they can move you up the line is telling you something that isn't true. What you can control is your side: filing a complete, accurate package the first time so there's nothing to send back.",
  },
  {
    q: "What's the most common reason applications take longer than six months?",
    a: "An incomplete package. A missing notarization or an unanswered question means a letter from the License Division and weeks of waiting for your reply. Every gap in your paperwork is time added to the end.",
  },
  {
    q: "When should I take the 18-hour training course?",
    a: "Not first. Your training certificate must be dated within six months of when you file, so if you take the course and then spend five months collecting references, the certificate can go stale before you submit. Line the course up with the back half of your prep.",
  },
  {
    q: "How long does the paperwork take to put together?",
    a: "It varies a lot, because most of it depends on other people — four references who need to visit a notary, the adults in your home, an instructor's class schedule. People who work at it steadily tend to measure this in weeks. People who start and stop tend to measure it in months.",
  },
  {
    q: "Does the six months include the time to get ready?",
    a: "No. The six months is the NYPD's side, starting from a complete submission. Your prep time comes before that and is entirely separate — which is the good news, since it's the half you can actually do something about.",
  },
]

export default function TimelinePage() {
  return (
    <GuidePage
      name="timeline"
      title="How long does a NYC gun license take?"
      crumb={{ name: "Timeline", path: "/timeline" }}
      answer={{
        big: "About six months",
        sub: "With the NYPD, once your file is complete.",
        facts: [
          ["Your clock", "Getting ready. It starts today"],
          ["Their clock", "Interview, fingerprints, background check"],
        ],
      }}
      notes={["Reviewed September 2026", "Primary sources linked"]}
      sections={[
        {
          id: "article-answer",
          heading: "The short answer",
          label: "The short answer",
          body: (
            <FullAnswer>
              A NYC gun license takes <strong>roughly six months</strong> from a complete submission to
              the decision letter — covering the interview, fingerprinting, the FBI background check, and
              the character investigation. The clock starts when your application is complete, not when you
              decide to apply, so the time you spend getting your paperwork right comes on top of that.
              Nobody can make the NYPD move faster; the only half of the calendar anyone can control is your
              own.
            </FullAnswer>
          ),
        },
        {
          id: "article-stages",
          heading: "Stage by stage",
          label: "Stage by stage",
          body: (
            <>
              <p>
                Two clocks run here, not one. The first is yours and starts today. The second is the
                NYPD&apos;s and doesn&apos;t start until your file is complete.
              </p>
              <Stages items={STAGES} />
            </>
          ),
        },
        {
          id: "article-delays",
          heading: "What actually causes delays",
          label: "What causes delays",
          body: (
            <>
              <p>
                Almost every application that runs long runs long for one of these four reasons. All four
                happen before you file — which means all four are fixable.
              </p>
              <Cards items={DELAYS} />
            </>
          ),
        },
        {
          id: "article-honest",
          heading: "The honest part: the wait is the wait",
          label: "The wait is the wait",
          body: (
            <>
              <p>
                We won&apos;t pretend otherwise. The License Division decides on its own schedule, and no
                consultant, course, or fee changes that. What a good process does is make sure the six
                months is six months — not six months plus three rounds of letters asking for the thing you
                forgot. Here are the rules behind all of it, with sources:
              </p>
              <Rules facts={[FACTS.timeline, FACTS.trainingClock, FACTS.discretion, FACTS.youFile]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{
        href: "/eligibility",
        label: "Check your eligibility",
        note: "The fastest thing you can do today is find out where you stand.",
      }}
      related={[
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "How the process works, step by step", href: "/how-it-works" },
        { label: "Common questions", href: "/faq" },
      ]}
    />
  )
}
