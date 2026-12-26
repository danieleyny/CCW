import Link from "next/link"
import { FACTS } from "@/content/facts"
import { formatDate } from "@/lib/format"
import { getPublicFeeTable } from "@/lib/public-data"
import { buildMetadata } from "@/lib/seo"
import { FeeList, FullAnswer, Note, Rules } from "@/components/marketing/guide/blocks"
import { GuidePage } from "@/components/marketing/guide/GuidePage"

export const metadata = buildMetadata({
  title: "Current NYC Gun License Fees",
  description:
    "The current NYPD and NYS government fees for a NYC gun license, each with the agency that sets it and the date we last verified it. We never collect them.",
  path: "/fees",
})

/** The live fee table. Every amount comes from the fees table in the database, so an admin edit shows up here. We never collect these fees. */

export default async function FeesPage() {
  const rows = await getPublicFeeTable()
  // The retired officer's row is a waiver with no amount, so it is a note and not a fee.
  const payable = rows.filter((row) => row.key !== "retired_leo_application")
  const waiver = rows.find((row) => row.key === "retired_leo_application")
  const checked = rows.map((row) => row.updatedAt).filter(Boolean).sort().at(-1)
  const application = payable.find((row) => row.key === "nypd_application")?.amount
  const fingerprint = payable.find((row) => row.key === "dcjs_fingerprint")?.amount

  const FAQS = [
    {
      q: "What is the NYPD gun license application fee?",
      a: `${application ?? "The NYPD sets it"}, paid straight to the NYPD License Division. It's the same for new applications and renewals, and it isn't refundable.`,
    },
    {
      q: "How much is the fingerprint fee?",
      a: `${fingerprint ? `${fingerprint}. ` : ""}New York State sets it, and you pay it at your fingerprint appointment with the NYPD. It has been changing, so confirm the amount when they schedule you.`,
    },
    {
      q: "Do you collect any of these fees?",
      a: "No. You pay the government yourself, and the money never passes through us. Our own fee is separate, and you can see all of it on our pricing page.",
    },
    {
      q: "Are the fees refundable?",
      a: "No. You don't get either one back, whatever the decision is.",
    },
  ]

  return (
    <GuidePage
      name="fees"
      title="Current NYC gun license fees"
      crumb={{ name: "Government fees", path: "/fees" }}
      answer={{
        big: "Two government fees",
        sub: "You pay them yourself. Neither one comes to us.",
        facts: [
          ["NYPD application", application ?? "Set by the NYPD"],
          ["State fingerprints", fingerprint ?? "Set by the State"],
          ["If you're denied", "Not refunded"],
        ],
      }}
      notes={[checked ? `Amounts updated ${formatDate(checked)}` : "Amounts read from our records", "Primary sources linked"]}
      intro="Same amounts for everyone, whether you hire us or do it yourself."
      sections={[
        {
          id: "article-fees",
          heading: "The fees today",
          label: "Fees today",
          body: (
            <>
              {payable.length > 0 ? <FeeList rows={payable} /> : <p>We can’t show today’s amounts right now. The agencies below have them.</p>}
              {waiver && (
                <Note>
                <p><strong>Retired from law enforcement?</strong> The application fee can be waived, but you still pay for fingerprints. See <Link href="/retired-leo">retired officers</Link>.</p>
              </Note>
              )}
              <p>Agencies can change these at any time. Confirm the amount with them before you pay.</p>
            </>
          ),
        },
        {
          id: "article-answer",
          heading: "The full answer",
          label: "The full answer",
          body: (
            <>
              <FullAnswer>
                A NYC gun license has two government fees: the <strong>{application} NYPD application fee</strong> and the{" "}
                <strong>{fingerprint} State fingerprint fee</strong>. You pay both to the government, never to us, and neither is
                refunded whatever the decision is. Your training course and notaries are paid separately, to the people who provide
                them. <Link href="/cost">See the whole cost together</Link>.
              </FullAnswer>
            </>
          ),
        },
        {
          id: "article-rules",
          heading: "Who sets them",
          label: "Who sets them",
          body: (
            <>
              <p>Not us. Here&apos;s who does, and where to check.</p>
              <Rules facts={[FACTS.applicationFee, FACTS.fingerprintFee]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{ note: "Before you pay a fee you can’t get back, see if you qualify.", label: "Check your eligibility", href: "/eligibility" }}
      related={[
        { label: "What it costs all together", href: "/cost" },
        { label: "Everything a NYC gun license requires", href: "/requirements" },
        { label: "How long it takes", href: "/timeline" },
        { label: "Official sources and forms", href: "/resources" },
      ]}
    />
  )
}
