import { brand } from "@/config/brand"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules, Stages } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "If Your NYC Gun License Is Denied",
  description:
    "Denied a NYC gun license? A denial isn't the end — but challenging one is legal work. Here's what we help with, and when to call an attorney.",
  path: "/denied-appeal",
})

/** The most legally sensitive page on the site. Only an attorney may challenge a denial, so it hands people to one. Deadlines, procedures, forms and odds are deliberately absent: we have no sourced fact for any of them, and a wrong date could cost someone their chance. */

const FAQS = [
  {
    q: "My NYC gun license was denied. Is that the end?",
    a: "Not necessarily. You may be able to challenge the decision. That's legal representation, so the next person to talk to is a New York-licensed attorney, not us and not a consultant.",
  },
  {
    q: "Can you appeal my denial for me?",
    a: "No. Only a New York-licensed attorney may represent you before the NYPD License Division. We prepare documents and manage cases. We aren't a law firm.",
  },
  {
    q: "How long do I have to challenge a denial?",
    a: "The License Division sets the timelines, and they can depend on your letter. We won't quote you a deadline we can't source, because getting it wrong could cost you the option. Take your letter to a New York attorney quickly.",
  },
  {
    q: "Why was I denied?",
    a: "The reasons are in your letter and your file. The NYPD has full discretion over the decision, and there's no public formula. An attorney can read what happened in your case.",
  },
  {
    q: "Can I get my documents and case record from you?",
    a: "Yes. Everything in your case file is yours. Ask and we'll send you a complete copy, so you and your attorney can work from the real record.",
  },
  {
    q: "Can I just apply again?",
    a: "Maybe, and it might be the better route. But that's a legal judgment about your situation, and we're not allowed to make it. An attorney can.",
  },
]

export default function DeniedAppealPage() {
  return (
    <GuidePage
      name="denied"
      title="If your gun license is denied"
      crumb={{ name: "If you're denied", path: "/denied-appeal" }}
      answer={{
        big: "Call an attorney first",
        sub: "It isn’t always the end, but what comes next is legal work.",
        facts: [
          ["Your next call", "A New York attorney"],
          ["What to bring", "Your letter and your file"],
          ["When", "As soon as you can"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="We’d rather tell you this than sell you something."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A denial isn&apos;t necessarily the end, but it&apos;s the point where you should talk to a <strong>New York-licensed attorney</strong>. Challenging it means being represented before the NYPD License Division, and only an attorney may do that. We can&apos;t. The License Division sets the timelines and the procedure, and what applies to you depends on your letter and your file.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-now",
          heading: "What to do now",
          label: "What to do",
          body: (
            <>
              <Stages
                items={[
                  {
                    title: "Find your denial letter",
                    when: "Today",
                    body: "Keep every page of it. The reasons and the instructions are in there.",
                  },
                  {
                    title: "Get your file",
                    when: "The same day",
                    body: "If you worked with us, ask for your complete file. It's yours: every document, every date and what was submitted.",
                  },
                  {
                    title: "Call a New York attorney",
                    when: "As soon as you can",
                    body: "Give them both. They can tell you whether to challenge it or apply again, and by when.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-help",
          heading: "What we can and can't do",
          label: "Our part",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "We can send you your file",
                    body: "If you worked with us, you get all of it.",
                  },
                  {
                    title: "We can explain what was submitted",
                    body: "What went in, and when. We can't tell you what it means legally.",
                  },
                  {
                    title: "We can introduce you",
                    body: "Tell us what happened and we'll point you to a New York attorney who handles firearms licensing.",
                  },
                  {
                    title: "We won't guess at a deadline or your odds",
                    body: "We don't have a source for either, and a wrong date could cost you your chance.",
                  },
                ]}
              />
              <p>
                Call us at <a href={`tel:${brand.contact.phone.replace(/\D/g, "")}`}>{brand.contact.phone}</a> or email{" "}
                <a href={`mailto:${brand.contact.email}`}>{brand.contact.email}</a>.
              </p>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The two rules behind this",
          label: "The rules",
          body: (
            <>
              <Rules facts={[FACTS.youFile, FACTS.discretion]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Tell us what happened, and we’ll point you to a New York attorney.", label: "Talk to us", href: "/contact" }}
      related={[
        { label: "Do I need a lawyer?", href: "/do-i-need-a-lawyer" },
        { label: "What can disqualify you", href: "/disqualifiers" },
        { label: "Independent attorney", href: "/partners" },
        { label: "Official sources and forms", href: "/resources" },
      ]}
    />
  )
}
