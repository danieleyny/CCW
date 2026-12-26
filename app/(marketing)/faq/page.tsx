import { JsonLd, faqSchema } from "@/components/marketing/json-ld"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { RelatedLinks } from "@/components/marketing/page-blocks"
import { FaqSearch } from "@/components/marketing/faq-search/FaqSearch"
import { type Faq as Question } from "@/components/marketing/faq-search/match"
import { getPublicFees, getPublicPackages } from "@/lib/public-data"
import { type Fees } from "@/lib/fees"
import { buildMetadata } from "@/lib/seo"

export const metadata = buildMetadata({
  title: "NYC Gun License FAQ",
  description:
    "Straight answers on NYC gun license cost, timeline, training hours, references, disclosures, and what happens at the interview.",
  path: "/faq",
})

// Every legal claim below traces to the sourced fact base (content/facts.ts) or
// is procedural/company framing — no new legal assertions. Money comes from the
// `fees` table via getFees(). Answers are kept short (≈40–55 words) so each is a
// clean featured-snippet / AI-citation candidate.
// `also` holds the other words people type for the same question.
const buildFaqs = (fees: Fees, ourFee: string | undefined): Question[] => [
  {
    q: "How do I get a gun license in NYC?",
    also: "apply start steps process permit begin",
    a: "You apply through the NYPD License Division: confirm you're eligible, complete New York's 18-hour firearms course, assemble your documents (references, cohabitant affidavits, proof of residence, photos, and disclosures), then submit your application, get fingerprinted, and attend an interview. Gun License NYC can prepare and organize your filing materials, but you review and submit your own application — and the NYPD decides the outcome.",
  },
  {
    q: "How long does the NYC concealed carry process take?",
    also: "time timeline months wait weeks fast when",
    a: "Roughly six months from a complete submission to the decision letter. The NYPD conducts an in-person interview, fingerprinting, an FBI background check, and a good-moral-character investigation. No one can rush the License Division — the only part you control is preparing a complete, correct application before you file.",
  },
  {
    q: "How much does a NYC gun license cost?",
    also: "price fee fees pay money charge total dollars expensive",
    a: `The NYPD charges a ${fees.applicationFee} handgun license fee plus the ${fees.fingerprintFee} DCJS fingerprinting fee, paid directly to the government and non-refundable. You'll also pay a state-certified instructor for the 18-hour course. Gun License NYC's fee is separate${ourFee ? `: ${ourFee}, paid once` : ""}.`,
  },
  {
    q: "What training is required?",
    also: "class classes course hours 18 test exam range safety instructor",
    a: "New York's CCIA requires 18 hours total — 16 hours of in-person classroom instruction plus 2 hours of live-fire range training with a state-approved instructor, and a written test passed at 80% or higher.",
  },
  {
    q: "How current does my training certificate have to be?",
    also: "class time expire expired six months date course old",
    a: "Your training certificate must be dated within 6 months of when you file. If it ages out before your application is submitted, you'll need to retake the course — which is why timing the training against the rest of your file matters.",
  },
  {
    q: "How old do I have to be to apply?",
    also: "age 21 years minimum",
    a: "You must be at least 21 years old to apply for a NYC handgun license through the NYPD License Division.",
  },
  {
    q: "What documents do I need?",
    also: "papers paperwork checklist photos safe id proof social media files",
    a: "A government photo ID, four notarized character references, a notarized cohabitant affidavit for everyone 18 or older in your home, proof of training, two photos of your gun safe (door open and closed), and proof of residence or business. You may see a social media list mentioned too. A federal court order has that rule on hold, so it's optional.",
  },
  {
    q: "How many character references do I need, and do they need to be notarized?",
    also: "documents letters friends notary people",
    a: "A carry license takes four, and at least two can't be family. A premises license takes two, and neither can be family. All of them must be notarized. We send each of your references a secure link so they can complete and notarize their statement without you having to chase them.",
  },
  {
    q: "Does the process differ by borough?",
    also: "brooklyn queens bronx manhattan staten island",
    a: "No. The NYPD License Division runs one centralized process for all five boroughs — same forms, same training, same investigation, same standard — whether you live in Manhattan, Brooklyn, Queens, the Bronx, or Staten Island. Your borough is an address on the application, not a separate category.",
  },
  {
    q: "Do I have to disclose a sealed or dismissed arrest?",
    also: "criminal record history arrested conviction disqualify lawyer",
    a: "Yes. Sealed and dismissed arrests are still disclosed on a New York firearms application. We're candor-maximizing, never disclosure-minimizing — if your history raises a question specific to your situation, we route you to a licensed attorney rather than advise on it ourselves.",
  },
  {
    q: "Can a company file the application for me?",
    also: "submit portal help concierge do it service",
    a: "No. You control the NYPD portal account, enter or confirm the information, complete the final acknowledgements, pay, and submit. Full Concierge prepares, checks, organizes, and guides you screen by screen. Only a New York-licensed attorney may represent an applicant before the License Division.",
  },
  {
    q: "How long is a NYC carry license valid?",
    also: "time renew renewal expire expiration three years recertification",
    a: "A NYC carry license is issued for a three-year term, and New York requires firearms recertification on the State's schedule to keep it from lapsing. We track your renewal and recertification dates so nothing expires by surprise.",
  },
  {
    q: "Can you promise I'll be approved?",
    also: "approval denied denial chance odds",
    a: "No. Gun License NYC assists with and guides your application — we do not issue licenses and cannot promise a specific outcome. The NYPD retains full investigative discretion over the decision.",
  },
  {
    q: "I don't live in NYC. Can you still help?",
    also: "outside live non resident long island new jersey westchester nassau special carry state",
    a: "Yes. Non-residents with a NYC place of business, or those who need a Special Carry license, are handled on a dedicated track.",
  },
]

export default async function Faq() {
  const [fees, packages] = await Promise.all([getPublicFees(), getPublicPackages()])
  const FAQS = buildFaqs(fees, (packages.find((p) => p.featured) ?? packages[0])?.priceLabel)
  return (
    <div className="guide-page">
      <JsonLd data={faqSchema(FAQS)} />
      <FaqSearch
        faqs={FAQS}
        crumbs={<Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }]} />}
      />

      <RelatedLinks
        links={[
          { label: "Everything a NYC gun license requires", href: "/requirements" },
          { label: "What it costs, all-in", href: "/cost" },
          { label: "How long it takes", href: "/timeline" },
          { label: "Find your borough's page", href: "/gun-license" },
        ]}
      />
    </div>
  )
}
