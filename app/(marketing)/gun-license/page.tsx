import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "NYC Gun License by Borough",
  description:
    "Getting a NYC gun license in Manhattan, Brooklyn, Queens, the Bronx, or Staten Island? The NYPD process is identical citywide — here's the one standard.",
  path: "/gun-license",
})

/** The hub for the five borough guides. There is one citywide process, so nothing here may claim a borough has its own rule. */

const FAQS = [
  {
    q: "Is the gun license process different in each NYC borough?",
    a: "No. The NYPD License Division runs one process for all five boroughs. The forms, the training, the references, the investigation and the standard are the same wherever you live in the city.",
  },
  {
    q: "Does my borough affect how long it takes?",
    a: "No. Roughly six months from a complete application is typical citywide, and the NYPD decides the timing. No address moves you up. What you can control is the part before you file: getting a complete, correct application together.",
  },
  {
    q: "Why have a page for each borough if the rules are the same?",
    a: "Because people's homes and schedules differ. A studio raises different storage questions than a house, and a shared apartment means more people signing. Each page answers what people there usually ask.",
  },
  {
    q: "Do I have to live in the borough to apply through the NYPD?",
    a: "Residents of the five boroughs apply through the NYPD License Division. People who live elsewhere but have a business in the city, or who need a Special Carry license, follow a separate path.",
  },
]

export default function GunLicenseHubPage() {
  return (
    <GuidePage
      name="boroughs"
      title="NYC gun license, by borough"
      crumb={{ name: "Gun license by borough", path: "/gun-license" }}
      answer={{
        big: "One set of rules",
        sub: "All five boroughs use the same process.",
        facts: [
          ["Forms and training", "The same everywhere"],
          ["The wait", "About six months, everywhere"],
          ["What changes", "Your home and who lives in it"],
        ],
      }}
      notes={["Reviewed December 2026", "Primary sources linked"]}
      intro="Your borough is an address on the application. It isn’t a separate line."
      sections={[
        {
          id: "article-boroughs",
          heading: "Pick your borough",
          label: "Pick your borough",
          body: (
            <>
              <p>The rules match. The questions people ask don&apos;t.</p>
              <Cards
                items={[
                  {
                    title: "Manhattan",
                    body: "Where a safe goes in a small apartment, and which roommates sign.",
                    href: "/gun-license/manhattan",
                  },
                  {
                    title: "Brooklyn",
                    body: "Getting everyone at home to a notary.",
                    href: "/gun-license/brooklyn",
                  },
                  {
                    title: "Queens",
                    body: "Fitting 18 hours of training around work.",
                    href: "/gun-license/queens",
                  },
                  {
                    title: "The Bronx",
                    body: "Lining up four people to vouch for you.",
                    href: "/gun-license/bronx",
                  },
                  {
                    title: "Staten Island",
                    body: "Which steps need a trip, and which don't.",
                    href: "/gun-license/staten-island",
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>Getting a gun license works the same way in every borough. The <strong>NYPD License Division handles handgun licensing centrally</strong> for Manhattan, Brooklyn, Queens, the Bronx and Staten Island. You use the same forms, take the same 18 hours of training for a carry license, give the same notarized references and wait the same roughly six months after you file a complete application. No borough has its own rule, its own desk or a faster line.</FullAnswer>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "The rules, with sources",
          label: "The rules",
          body: (
            <>
              <p>Each of these is set by someone other than us.</p>
              <Rules facts={[FACTS.age, FACTS.training, FACTS.references, FACTS.cohabitants, FACTS.timeline, FACTS.youFile]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Your borough doesn’t decide where you stand. Two minutes will show you what does.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "How the whole process works", href: "/how-it-works" },
      ]}
    />
  )
}
