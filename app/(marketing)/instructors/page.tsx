import Link from "next/link"
import LicensePath from "@/components/home/LicensePath/LicensePath"
import TrainingSection from "@/components/marketing/training/TrainingSection"
import { getNextTrainingClass } from "@/lib/training/server"
import { buildMetadata } from "@/lib/seo"
import { Button } from "@/components/ui/button"
import { PageHero } from "@/components/marketing/page-hero"
import { Breadcrumbs } from "@/components/marketing/breadcrumbs"
import { DirectAnswer, FaqBlock, RelatedLinks } from "@/components/marketing/page-blocks"

export const metadata = buildMetadata({
  title: "NYC Concealed Carry Classes",
  description:
    "The 18-hour NYC concealed carry course in Manhattan, Brooklyn, New Jersey or at your home or office, with YAD Tactical Academy.",
  path: "/instructors",
})

/** Our own calendar appears only while one of our classes is open. */
export const revalidate = 60

export default async function InstructorsPage() {
  const course = await getNextTrainingClass()

  const FAQS = [
    {
      q: "What is the 18-hour course NYC requires?",
      a: "New York's Concealed Carry Improvement Act requires 18 hours of firearms-safety training — 16 hours of classroom instruction plus 2 hours of live-fire — with a state-approved instructor, plus a written test passed at 80% or higher. It is taken in person.",
    },
    {
      q: "How do I pick a date?",
      a: "Tell us where you want to train and which class you need. We introduce you to YAD Tactical Academy by email, and you agree on a date together. You pay YAD directly.",
    },
  ]

  return (
    <>
      <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Instructors", path: "/instructors" }]} />
      <PageHero
        eyebrow="Training"
        title="NYC concealed carry classes"
        subtitle="Choose where to train, and we’ll introduce you."
      />

      <section className="mx-auto max-w-3xl px-4 pb-4 pt-8 sm:px-6">
        <DirectAnswer>
          The 18-hour concealed carry course includes 16 hours of classroom instruction and 2 hours of live-fire training in person.
        </DirectAnswer>
      </section>

      {/* The section that owns #training is whichever comes first. */}
      {course ? <TrainingSection /> : null}
      <LicensePath id={course ? "license-path" : "training"} />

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
