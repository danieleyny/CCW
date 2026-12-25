import { getPublicPackages, getPublicFees } from "@/lib/public-data"
import { externalCostEstimates } from "@/config/brand"
import { FACTS } from "@/content/facts"
import { buildMetadata } from "@/lib/seo"
import { FullAnswer, Rules } from "@/components/marketing/guide/blocks"
import { CostTotal } from "@/components/marketing/guide/CostTotal"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "How Much Does a NYC Gun License Cost?",
  description:
    "The honest all-in cost of a NYC gun license: our fee, the NYPD and State fees you pay directly, and typical training and notary ranges — nothing marked up.",
  path: "/cost",
  hreflang: "/cost",
})

export default async function CostPage() {
  const [packages, fees] = await Promise.all([getPublicPackages(), getPublicFees()])
  const concierge = packages.find((p) => p.key === "full_concierge") ?? packages.find((p) => p.featured)

  // Every number here is computed from the same DB rows the rest of the site uses.
  const govCents = fees.applicationCents + fees.fingerprintCents
  const low = (concierge?.priceCents ?? 0) + externalCostEstimates.training.lowCents + govCents + externalCostEstimates.notary.lowCents
  const high = (concierge?.priceCents ?? 0) + externalCostEstimates.training.highCents + govCents + externalCostEstimates.notary.highCents
  const usd = (c: number) => `$${(Math.round(c / 5000) * 50).toLocaleString("en-US")}`

  const FAQS = [
    {
      q: "How much does a NYC gun license cost in total?",
      a: `Expect roughly ${usd(low)} to ${usd(high)} all-in. That includes the ${fees.applicationFee} NYPD application fee and the ${fees.fingerprintFee} State fingerprint fee, which you pay directly to the government, plus your 18-hour training course and notarization — both billed by the providers, not by us. Our concierge fee is the only part paid to Gun License NYC.`,
    },
    {
      q: "What is the NYPD gun license application fee?",
      a: `The NYPD handgun license application fee is ${fees.applicationFee}. It is paid directly to the NYPD, it is not refundable, and it is never collected by us.`,
    },
    {
      q: "What does the fingerprinting cost?",
      a: `The fingerprint fee is ${fees.fingerprintFee}, paid to New York State. Like the application fee, it is not refundable and we never collect it.`,
    },
    {
      q: "How much is the 18-hour training course?",
      a: "Instructors set their own prices, so it varies — typically a few hundred dollars in New York City. You pay your instructor directly and we never mark it up.",
    },
    {
      q: "Are there costs you don't tell me about up front?",
      a: "No. The breakdown on this page is the whole picture: our fee, the two government fees, training, and notarization. If a cost isn't listed here, we didn't hide it — tell us and we'll add it.",
    },
  ]

  return (
    <GuidePage
      name="cost"
      title="How much does a NYC gun license cost?"
      crumb={{ name: "Cost", path: "/cost" }}
      answer={{
        big: `${usd(low)} to ${usd(high)}`,
        sub: "All in, with our fee included.",
        facts: [
          [fees.applicationFee, "NYPD application fee"],
          [fees.fingerprintFee, "State fingerprint fee"],
          ["The rest", "Training, notary and our fee"],
        ],
      }}
      notes={["Prices from our live records", "Nothing marked up"]}
      intro="Here is every dollar, who it goes to, and which part is actually ours."
      sections={[
        {
          id: "answer",
          heading: "What it comes to",
          label: "The full answer",
          body: (
            <FullAnswer>
              A NYC gun license costs roughly <strong>{usd(low)} to {usd(high)} all-in</strong>. That breaks down into the {fees.applicationFee} NYPD
              application fee and the {fees.fingerprintFee} State fingerprint fee, both paid directly to the government, plus your 18-hour safety course
              and notarization, which are billed by those providers. Only the concierge fee is paid to Gun License NYC, and we never mark up anything
              else.
            </FullAnswer>
          ),
        },
        {
          id: "total",
          heading: "Add up yours",
          body: <CostTotal packages={packages} fees={fees} estimates={externalCostEstimates} />,
        },
        {
          id: "who",
          heading: "Who sets these costs",
          label: "Who sets the prices",
          body: (
            <>
              <p>We don’t set any of the government amounts, and we can’t refund them. Here’s who does, and where to check us:</p>
              <Rules facts={[FACTS.applicationFee, FACTS.fingerprintFee, FACTS.training]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Before you spend anything, find out where you stand.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "The current government fees, in a table", href: "/fees" },
        { label: "How long a NYC gun license takes", href: "/timeline" },
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "Compare our packages", href: "/pricing" },
      ]}
    />
  )
}
