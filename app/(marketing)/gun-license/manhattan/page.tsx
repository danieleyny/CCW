import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"
import { JsonLd, boroughServiceSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Gun License in Manhattan",
  description:
    "Applying for a gun license from Manhattan: the same citywide NYPD rules, plus the storage and roommate questions that come with NYC apartments.",
  path: "/gun-license/manhattan",
})

/** Manhattan's angle: being close buys nothing, and small apartments raise storage and roommate questions. The rules themselves are citywide. */

const FAQS = [
  {
    q: "Is the gun license process different in Manhattan?",
    a: "No. The NYPD License Division runs one process for all five boroughs, with the same forms, training, references, investigation and standard.",
  },
  {
    q: "Does living in Manhattan make my application move faster?",
    a: "No. The License Division decides both the outcome and the pace, and no address moves you up. Roughly six months from a complete application is typical citywide. The part you can speed up is the part before you file.",
  },
  {
    q: "I live in a Manhattan studio. Do I still need a gun safe?",
    a: "Yes. Photos of your safe, with the door open and closed, are part of the application, and New York's safe-storage rules apply to a home of any size.",
  },
  {
    q: "My building is a co-op. Does the NYPD ask my landlord or board?",
    a: "The rules ask for a notarized statement from everyone 18 or older living in your home. That means the people inside your apartment, not your board, managing agent or neighbors.",
  },
]

export default function ManhattanGunLicensePage() {
  return (
    <>
      <JsonLd data={boroughServiceSchema("Manhattan")} />
    <GuidePage
      name="manhattan"
      title="Gun license in Manhattan"
      crumb={{ name: "Manhattan", path: "/gun-license/manhattan" }}
      under={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "Same rules, smaller rooms",
        sub: "Being close to the License Division doesn’t speed anything up.",
        facts: [
          ["Rules", "The same citywide"],
          ["A small apartment", "Still needs a safe"],
          ["Roommates 18 or older", "Each signs a statement"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="What’s different here is the apartment, not the application."
      sections={[
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>A Manhattan gun license uses exactly the same NYPD rules as every other borough. <strong>There is no separate Manhattan process, form or standard.</strong> The License Division handles the whole city, so you take the same training, give the same notarized references and wait the same roughly six months after filing. What a Manhattan apartment does change is where your safe goes and who has to sign.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-apartment",
          heading: "What a small apartment changes",
          label: "Your apartment",
          body: (
            <>
              <Cards
                items={[
                  {
                    title: "Find the spot for the safe first",
                    body: "Photos of your safe, door open and door closed, go in with your application. A studio doesn't excuse you from that or from the State's storage rules. Pick the spot before you take the pictures.",
                  },
                  {
                    title: "Count your roommates",
                    body: "Everyone 18 or older who lives in your apartment signs a notarized statement. One roommate means one more person who needs a notary. Find that out in the first week.",
                  },
                  {
                    title: "Your building isn't your household",
                    body: "The statement is about the people inside your apartment. Your neighbors, co-op board and managing agent aren't part of it.",
                  },
                  {
                    title: "Being nearby isn't being ahead",
                    body: "There's no Manhattan desk and no shorter line. The NYPD decides the timing for everyone.",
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
              <Rules facts={[FACTS.safe, FACTS.storage, FACTS.cohabitants, FACTS.discretion, FACTS.timeline]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Before you measure for a safe, see if you qualify.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Gun license in Brooklyn", href: "/gun-license/brooklyn" },
        { label: "Gun license in Queens", href: "/gun-license/queens" },
      ]}
    />
    </>
  )
}
