import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules, Stages } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"
import { JsonLd, boroughServiceSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Gun License in Brooklyn",
  description:
    "Applying for a gun license from Brooklyn: the citywide NYPD rules, plus the household statements that trip up shared and multi-family homes.",
  path: "/gun-license/brooklyn",
})

/** Brooklyn's angle: full homes, and getting every adult in them to a notary. */

const FAQS = [
  {
    q: "Are the gun license rules different in Brooklyn?",
    a: "No. The NYPD License Division handles the whole city, and the rules are identical in all five boroughs. There is no Brooklyn form and no Brooklyn standard.",
  },
  {
    q: "Who counts as an adult living in my home?",
    a: "Everyone 18 or older who lives in your residence, not your whole building. A roommate signs. A partner who lives with you signs. Parents in a separate unit downstairs are usually a separate household. If it isn't clear, ask before you file.",
  },
  {
    q: "I live in a Brooklyn apartment with three roommates. Is that a problem?",
    a: "It doesn't disqualify you. It means three people who each need to sign in front of a notary. Ask them early and make the notary step easy, because your application waits for the last one.",
  },
  {
    q: "Does my landlord have to know I'm applying?",
    a: "Nothing in the licensing rules requires you to tell a landlord. Your lease is a separate matter between you and them. What the rules do require is a statement from each adult you live with, photos of your safe, and following New York's storage rules.",
  },
]

export default function BrooklynGunLicensePage() {
  return (
    <>
      <JsonLd data={boroughServiceSchema("Brooklyn")} />
    <GuidePage
      name="brooklyn"
      title="Gun license in Brooklyn"
      crumb={{ name: "Brooklyn", path: "/gun-license/brooklyn" }}
      under={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "Everyone at home signs",
        sub: "Everyone 18 or older, each in front of a notary.",
        facts: [
          ["Rules", "The same citywide"],
          ["Roommates and family", "They sign if they live with you"],
          ["A separate unit downstairs", "A different household"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="In a full house, the paperwork is mostly other people’s calendars."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A Brooklyn gun license follows the same citywide NYPD rules as any other. <strong>Your borough changes nothing about the process.</strong> What tends to be harder here is the household paperwork. Everyone 18 or older living in your home signs a notarized statement, and Brooklyn has plenty of homes with several adults in them. Collecting those signatures is where a file usually gets stuck.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-who",
          heading: "Who has to sign",
          label: "Who signs",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Roommates",
                    body: "Yes, if they're 18 or older and live in your apartment. It doesn't matter who's on the lease.",
                  },
                  {
                    title: "Your partner",
                    body: "Yes, if they live with you.",
                  },
                  {
                    title: "Grown children and parents",
                    body: "Yes, if they share your home. In a two-family house, a separate unit is usually a separate household.",
                  },
                  {
                    title: "Not sure about someone?",
                    body: "Ask before you file. Don't guess on the form.",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-order",
          heading: "The order that works",
          label: "What order",
          body: (
            <>
              <Stages
                items={[
                  {
                    title: "List everyone who has to sign",
                    when: "First",
                    body: "The adults at home, plus your references. Three roommates and four references is seven people.",
                  },
                  {
                    title: "Ask them all at once",
                    when: "The same week",
                    body: "Tell each person what it is, that it needs a notary, and when you need it back. Online notaries work for people with odd hours.",
                  },
                  {
                    title: "Book your training",
                    when: "Once the papers are moving",
                    body: "Your certificate has to be dated within six months of filing. Take the class first, spend months chasing signatures, and you could have to take it again.",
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
              <Rules facts={[FACTS.cohabitants, FACTS.references, FACTS.trainingClock, FACTS.storage]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "See where you stand before you ask everyone to sign.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Gun license in Queens", href: "/gun-license/queens" },
        { label: "Gun license in Manhattan", href: "/gun-license/manhattan" },
      ]}
    />
    </>
  )
}
