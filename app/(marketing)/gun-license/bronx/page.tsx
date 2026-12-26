import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules, Stages } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"
import { JsonLd, boroughServiceSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Gun License in The Bronx",
  description:
    "Applying for a gun license from the Bronx: the identical citywide NYPD rules, and a practical way to line up your notarized references.",
  path: "/gun-license/bronx",
})

/** The Bronx's angle: four references, and getting each of them to a notary. */

const FAQS = [
  {
    q: "Does the Bronx have its own gun license requirements?",
    a: "No. The NYPD License Division handles all five boroughs under one set of rules, with the same training, references, disclosures and standard.",
  },
  {
    q: "Who should I ask to be a character reference?",
    a: "People who know you well and will actually get it done. For a carry license you need four, and at least two can't be family. Your application waits for the slowest one, so choose people who follow through.",
  },
  {
    q: "What if a reference or someone at home won't get their form notarized?",
    a: "Your application waits. The references and the household statements are both required. If someone won't do it, find out early. You can choose a different reference, but everyone 18 or older at home still has to sign.",
  },
  {
    q: "Everyone I'd ask lives in the neighborhood. Does that help?",
    a: "It makes the notary trips easier, and the paperwork stage is the part you control. It doesn't affect the NYPD's decision.",
  },
]

export default function BronxGunLicensePage() {
  return (
    <>
      <JsonLd data={boroughServiceSchema("The Bronx")} />
    <GuidePage
      name="bronx"
      title="Gun license in The Bronx"
      crumb={{ name: "The Bronx", path: "/gun-license/bronx" }}
      under={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "Four people vouch for you",
        sub: "For a carry license, each signs in front of a notary.",
        facts: [
          ["Rules", "The same citywide"],
          ["Family", "Two at most"],
          ["Your application waits for", "The slowest one"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Nothing else in this process depends so much on someone doing you a favor."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A Bronx gun license is judged under the same citywide NYPD rules as any other. <strong>No borough has its own requirements.</strong> What decides how fast your application comes together is other people. A carry license takes four notarized character references, and at least two can&apos;t be family. Everyone 18 or older living in your home signs a notarized statement too. That can easily be six or seven people, each finding an hour and a notary.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-choose",
          heading: "Choosing your four",
          label: "Who to ask",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Pick people who follow through",
                    body: "An impressive title doesn't earn extra points. A form that never gets to a notary is worth nothing.",
                  },
                  {
                    title: "Mix them up",
                    body: "A neighbor, a coworker, an old friend. At least two have to be from outside your family.",
                  },
                  {
                    title: "Ask a couple of extras",
                    body: "People move, get busy or say no. A spare keeps you from starting over.",
                  },
                  {
                    title: "Applying for a premises license?",
                    body: "You need two references, and neither can be family.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-order",
          heading: "Getting it done",
          label: "What order",
          body: (
            <>
              <Stages
                items={[
                  {
                    title: "Ask everyone at once",
                    when: "Week one",
                    body: "Say what it is, that it needs a notary, and the date you need it back.",
                  },
                  {
                    title: "Make the notary easy",
                    when: "The same week",
                    body: "A notary near them works, and so does an online one.",
                  },
                  {
                    title: "Check each one as it comes in",
                    when: "As they arrive",
                    body: "Look for the signature, the notary stamp and the date.",
                  },
                  {
                    title: "Then book your training",
                    when: "When the last few are close",
                    body: "Your certificate has to be dated within six months of filing, so don't start that clock too soon.",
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
              <Rules facts={[FACTS.references, FACTS.cohabitants, FACTS.trainingClock, FACTS.discretion]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "See if you qualify before you ask anyone for a favor.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Gun license in Manhattan", href: "/gun-license/manhattan" },
        { label: "Gun license in Queens", href: "/gun-license/queens" },
      ]}
    />
    </>
  )
}
