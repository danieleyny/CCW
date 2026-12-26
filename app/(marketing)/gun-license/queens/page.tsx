import Link from "next/link"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"
import { JsonLd, boroughServiceSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Gun License in Queens",
  description:
    "Applying for a gun license from Queens: the same citywide NYPD rules, plus how to fit 18 hours of training around a working week.",
  path: "/gun-license/queens",
})

/** Queens's angle: long hours and long trips, so the training is a scheduling question. */

const FAQS = [
  {
    q: "Is there a different gun license process for Queens?",
    a: "No. The NYPD licenses handguns for the whole city from one place, and the requirements are the same in every borough.",
  },
  {
    q: "Do I have to take the training course in Queens?",
    a: "No. The 18 hours have to be with a state-approved instructor. The rule says nothing about which borough. Choose by schedule and approval, not distance.",
  },
  {
    q: "Can I do the 18 hours on weekends?",
    a: "That depends on the instructor, because each sets their own schedule. Ask about dates before you pay.",
  },
  {
    q: "I work long hours. What should I line up first?",
    a: "Not the training. Your certificate has to be dated within six months of when you file. Start with what depends on other people, which is your notarized references and the statements from adults at home, and book the 18 hours as the file comes together.",
  },
]

export default function QueensGunLicensePage() {
  return (
    <>
      <JsonLd data={boroughServiceSchema("Queens")} />
    <GuidePage
      name="queens"
      title="Gun license in Queens"
      crumb={{ name: "Queens", path: "/gun-license/queens" }}
      under={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "Find 18 hours",
        sub: "The rules are citywide. The hard part is your calendar.",
        facts: [
          ["In class", "16 hours"],
          ["At the range", "2 hours"],
          ["Your certificate", "Must be under six months old when you file"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Work weeks don’t bend for a training course. A good plan does."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A Queens gun license follows the same citywide NYPD rules as every other borough. <strong>The requirements don&apos;t change from neighborhood to neighborhood.</strong> For a carry license, the piece that usually sets the calendar is the training: 16 hours in class plus 2 hours of live fire with a state-approved instructor. It doesn&apos;t matter which borough you take it in. It matters that your certificate is dated within six months of when you file.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-training",
          heading: "Fitting in the training",
          label: "The training",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Pick the calendar, not the map",
                    body: "Choose an instructor by their state approval and their open dates. The class and the range are often in different places anyway.",
                  },
                  {
                    title: "Ask about the range first",
                    body: "The two hours of live fire usually have the fewest openings. Ask when they can seat you before you pay.",
                  },
                  {
                    title: "Spread it out if you need to",
                    body: "It's 18 hours however you find them. Ask whether the class runs on weekends or evenings.",
                  },
                  {
                    title: "Don't take it first",
                    body: "Start with the people who need a notary: your references and the adults at home. Then book the class, so the certificate is still fresh when you file.",
                  },
                ]}
              />
              <p>
                You can also <Link href="/instructors">see classes near you</Link>, or have an instructor come to you.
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
              <Rules facts={[FACTS.training, FACTS.trainingClock, FACTS.references, FACTS.timeline]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Before you give up a weekend, see if you qualify.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Gun license in Brooklyn", href: "/gun-license/brooklyn" },
        { label: "Gun license in The Bronx", href: "/gun-license/bronx" },
      ]}
    />
    </>
  )
}
