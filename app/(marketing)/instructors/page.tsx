import Link from "next/link"
import TrainingSection from "@/components/marketing/training/TrainingSection"
import { buildMetadata } from "@/lib/seo"
import { Button } from "@/components/ui/button"
import { PageHero } from "@/components/marketing/page-hero"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { DirectAnswer, FaqBlock, RelatedLinks } from "@/components/marketing/page-blocks"

export const metadata = buildMetadata({
  title: "NYC Concealed Carry Training Calendar",
  description:
    "Check upcoming NYC concealed carry course dates, register for a class or join the waitlist.",
  path: "/instructors",
})

export default async function InstructorsPage() {

  const FAQS = [
    {
      q: "What is the 18-hour course NYC requires?",
      a: "New York's Concealed Carry Improvement Act requires 18 hours of firearms-safety training — 16 hours of classroom instruction plus 2 hours of live-fire — with a state-approved instructor, plus a written test passed at 80% or higher. It is taken in person.",
    },
    {
      q: "Where can I find class dates?",
      a: "Check the calendar below for dates and availability. If registration is closed, you can join the waitlist.",
    },
  ]

  return (
    <>
      <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Instructors", path: "/instructors" }]} />
      <PageHero
        eyebrow="Training calendar"
        title="NYC concealed carry classes"
        subtitle="Check dates, register or join the waitlist."
      />

      <section className="mx-auto max-w-3xl px-4 pb-4 pt-8 sm:px-6">
        <DirectAnswer>
          The 18-hour concealed carry course includes 16 hours of classroom instruction and 2 hours of live-fire training in person.
        </DirectAnswer>
      </section>

      <TrainingSection />

      <section className="border-t border-hairline">
        <div className="mx-auto max-w-3xl px-4 py-12 text-center sm:px-6">
          <h2 className="font-display text-2xl font-semibold">Prefer your own date?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-text-mid">
            YAD Tactical Academy teaches private carry classes and renewals for New York City and New Jersey, at
            their locations or at your home or office.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/yad">Find my class</Link>
          </Button>
        </div>
      </section>

      <FaqBlock faqs={FAQS} />

      <section className="border-t border-hairline">
        <div className="mx-auto max-w-3xl px-4 py-12 text-center sm:px-6">
          <Button asChild size="lg">
            <Link href="/eligibility">Check your eligibility</Link>
          </Button>
        </div>
      </section>

      <RelatedLinks
        links={[
          { label: "The 18-hour CCIA course, explained", href: "/blog/18-hour-ccia-course-nyc" },
          { label: "Everything a NYC gun license requires", href: "/requirements" },
          { label: "How the whole process works", href: "/how-it-works" },
          { label: "What it costs", href: "/cost" },
        ]}
      />
    </>
  )
}
