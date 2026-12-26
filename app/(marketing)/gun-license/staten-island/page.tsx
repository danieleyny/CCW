import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"
import { JsonLd, boroughServiceSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Gun License in Staten Island",
  description:
    "Applying for a gun license from Staten Island: the same citywide NYPD rules, which steps need a trip, and which ones you can do from home.",
  path: "/gun-license/staten-island",
})

/** Staten Island's angle: which steps need you there in person. */

const FAQS = [
  {
    q: "Is the gun license process different on Staten Island?",
    a: "No. The NYPD License Division handles all five boroughs, and the rules and the standard are the same.",
  },
  {
    q: "Am I at a disadvantage applying from Staten Island?",
    a: "No. There's one standard for the whole city, and no borough gets a faster line. Distance affects your travel, not how your application is judged.",
  },
  {
    q: "Which parts require me to leave Staten Island?",
    a: "That depends on where your instructor teaches and where the range is, so ask before you book. The NYPD sets your interview and fingerprint appointment. Your references can use a notary near them.",
  },
  {
    q: "Can I do the whole thing without going in person?",
    a: "No. You can't do two hours of live fire from home, and the License Division interviews and fingerprints you in person. You can do the rest of the preparation from home.",
  },
]

export default function StatenIslandGunLicensePage() {
  return (
    <>
      <JsonLd data={boroughServiceSchema("Staten Island")} />
    <GuidePage
      name="staten"
      title="Gun license in Staten Island"
      crumb={{ name: "Staten Island", path: "/gun-license/staten-island" }}
      under={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "Most of it happens at home",
        sub: "Only a few steps need you there in person.",
        facts: [
          ["Your training", "Class and range, in person"],
          ["The NYPD", "Interview and fingerprints, in person"],
          ["Everything else", "From your kitchen table"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="The rules don’t care how far away you live. Your calendar might."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A Staten Island gun license uses the same NYPD rules as the rest of the city. <strong>Distance changes none of them.</strong> One License Division handles every borough, with one standard and the same roughly six-month wait after a complete application. The useful question is which steps you have to show up for, and there are fewer than most people expect.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-trips",
          heading: "What needs a trip",
          label: "What needs a trip",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Your training",
                    body: "16 hours in class and 2 hours of live fire for a carry license. Ask where the range is before you book, because it's often somewhere else.",
                  },
                  {
                    title: "The NYPD appointment",
                    body: "They interview you and take your fingerprints. They set the date and the place.",
                  },
                  {
                    title: "A notary, for some papers",
                    body: "Your references and the adults at home can each use a notary near them, or one online. That's their errand, not your ferry ride.",
                  },
                  {
                    title: "Everything else is desk work",
                    body: "The forms, your history, the photos of your safe and all the reminders. You can do it from home.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The rules, with sources",
          label: "The rules",
          body: (
            <>
              <Rules facts={[FACTS.training, FACTS.references, FACTS.timeline, FACTS.youFile]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "This part needs no travel at all.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Gun license in Brooklyn", href: "/gun-license/brooklyn" },
        { label: "Gun license in Manhattan", href: "/gun-license/manhattan" },
      ]}
    />
    </>
  )
}
