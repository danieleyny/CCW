import Link from "next/link";
import { getPublicFees } from "@/lib/public-data";
import { FACTS } from "@/content/facts";
import { buildMetadata } from "@/lib/seo";
import { Cards, FullAnswer, Rules } from "@/components/marketing/guide/blocks";
import { GuidePage } from "@/components/marketing/guide/GuidePage";

export const metadata = buildMetadata({
  title: "NYC Gun License Requirements",
  description:
    "NYC gun license requirements: age 21, 18 hours of training, about 24 documents, and applicant-controlled filing — in plain English, with sources.",
  path: "/requirements",
  hreflang: "/requirements",
});

/**
 * The requirements OVERVIEW. Deliberately not the citation wall — the full
 * 24-document list with citations lives on /how-it-works, and the personalized
 * version lives behind /checklist. This page's job is to make the shape of the
 * thing legible in five minutes, then hand off. Every rule renders from
 * content/facts.ts.
 */

const DOCS = [
  {
    title: "Four character references",
    body: "Four people who'll vouch for you, each on a form they have to sign in front of a notary. They can't be relatives. This is the piece that depends most on other people, so it's the piece to start first.",
  },
  {
    title: "A statement from every adult at home",
    body: "Everybody 21 or older living in your home signs a notarized statement about you having a handgun there. Roommates count. Adult kids count. In-laws visiting for six months count.",
  },
  {
    title: "Three years of social media",
    body: "A list of the accounts you've had over the past three years. Not your passwords, not your posts — the accounts.",
  },
  {
    title: "Photos of your safe",
    body: "Two pictures of the safe you'll store the handgun in: one with the door open, one with it closed.",
  },
  {
    title: "Your full history, told straight",
    body: "Arrests, orders of protection, license denials, certain job separations. Sealed and dismissed arrests still get disclosed here — the instinct to leave those off is the single most dangerous instinct in this process. An omission is its own problem, separate from whatever happened.",
  },
  {
    title: "The ordinary paperwork",
    body: "Proof of who you are and where you live, your training certificate, passport photos, the application itself, and the fees. Tedious, not hard.",
  },
];

export default async function RequirementsPage() {
  const fees = await getPublicFees();

  const FAQS = [
    {
      q: "What are the requirements for a NYC gun license?",
      a: "Four things, at the top level: you must be at least 21, you must complete 18 hours of state-approved training, you must assemble roughly 24 documents — including four notarized character references, a notarized statement from every adult in your home, a three-year social media list, and photos of your safe — and you must file the application yourself with the NYPD License Division.",
    },
    {
      q: "How old do I have to be?",
      a: "21. There's no version of this for someone younger.",
    },
    {
      q: "How much training is required?",
      a: "18 hours — 16 hours of classroom instruction plus 2 hours of live fire — with a state-approved instructor, and a written test you have to pass at 80% or better. Your certificate has to be dated within six months of when you file, so don't take the course a year ahead of everything else.",
    },
    {
      q: "Do I have to tell them about an arrest that was sealed or dismissed?",
      a: "Yes. Sealed and dismissed arrests are still disclosed on a New York firearms application. We'll never help you leave something off — the whole point of a careful application is that it's complete and true. If your history is complicated, that's a conversation for an attorney, and we'll point you to one.",
    },
    {
      q: "Do my roommates really have to sign something?",
      a: "Yes. Every adult living in your home signs a notarized statement. It surprises people, and it's a common reason applications stall — so find out who needs to sign before you start collecting anything else.",
    },
    {
      q: "What does all of this cost?",
      a: `The two government fees are the ${fees.applicationFee} NYPD application fee and the ${fees.fingerprintFee} State fingerprint fee, both paid directly to the government. Training and notarization are billed by those providers. The full breakdown is on our cost page.`,
    },
  ];

  return (
    <GuidePage
      name="requirements"
      title="NYC gun license requirements"
      crumb={{ name: "Requirements", path: "/requirements" }}
      answer={{
        big: "Four things",
        sub: "It’s a long list, but it isn’t a mystery.",
        facts: [
          ["Your age", "21 or older"],
          ["Training", "18 hours, with a state-approved instructor"],
          ["Documents", "Your own list, from our free checklist"],
          ["Filing", "You submit it yourself"],
        ],
      }}
      notes={["Reviewed September 2026", "Primary sources linked"]}
      intro="None of it is hard on its own. All of it together is why people stall."
      sections={[
        {
          id: "article-overview",
          heading: "What it comes down to",
          label: "Overview",
          body: (
            <FullAnswer>
              A NYC gun license comes down to four things: you must be <strong>at least 21</strong>,
              you must complete <strong>18 hours of state-approved training</strong>, you must
              assemble <strong>about 24 documents</strong> — including four notarized character
              references, a notarized statement from every adult in your home, a three-year social
              media list, and photos of your safe — and you must{" "}
              <strong>file the application yourself</strong> with the NYPD License Division. None of
              it is hard on its own. All of it together is why people stall.
            </FullAnswer>
          ),
        },
        {
          id: "article-eligible",
          heading: "First: are you eligible?",
          label: "Eligibility",
          body: (
            <>
              <p>
                Before you spend a dollar on training, find out whether you can apply at all. The
                age rule is absolute. Everything else — your history, your household, your address —
                is worth understanding early, because it changes what your file looks like.
              </p>
              <Rules facts={[FACTS.age, FACTS.disclosure]} />
              <p>
                We can explain a rule. We can&apos;t tell you what your specific arrest means for
                your specific application — that&apos;s legal advice, and it takes a lawyer. If your
                history is complicated, we&apos;ll say so and point you to one.
              </p>
            </>
          ),
        },
        {
          id: "article-training",
          heading: "The training",
          label: "Training",
          body: (
            <>
              <p>
                18 hours, a state-approved instructor, and a test. The part people miss is the clock
                on it: your certificate goes stale. Take the course too early and you take it twice.
              </p>
              <Rules facts={[FACTS.training, FACTS.trainingClock]} />
            </>
          ),
        },
        {
          id: "article-documents",
          heading: "The documents",
          label: "Documents",
          body: (
            <>
              <p>
                Roughly two dozen of them. Here&apos;s what they actually are, without the form
                numbers:
              </p>
              <Cards items={DOCS} />
              <p>
                Not every item applies to everyone — the list changes depending on your track, your
                household, and your history.{" "}
                <Link href="/checklist">
                  Build your free personalized checklist
                </Link>{" "}
                to see just your list, or read{" "}
                <Link href="/how-it-works">
                  how it works
                </Link>{" "}
                for the full document list with citations.
              </p>
              <Rules
                facts={[FACTS.references, FACTS.cohabitants, FACTS.socialMedia, FACTS.safe]}
              />
            </>
          ),
        },
        {
          id: "article-filing",
          heading: "And then you submit your completed application",
          label: "Filing",
          body: (
            <>
              <p>
                The application is always yours, and you always sign and submit it. Full Concierge
                adds hands-on preparation and case management while keeping you in control of the
                application. Only a New York-licensed attorney can represent you at the License
                Division; our role is to prepare and organize the file before you submit it.
              </p>
              <Rules facts={[FACTS.youFile]} />
            </>
          ),
        },
      ]}
      faqs={FAQS}
      cta={{
        href: "/eligibility",
        label: "Check your eligibility",
        note: "Start where it's cheapest to start: finding out where you stand.",
      }}
      related={[
        { label: "Build your free personalized checklist", href: "/checklist" },
        { label: "Find a DCJS-approved instructor", href: "/instructors" },
        { label: "What a NYC gun license costs", href: "/cost" },
        { label: "Glossary of gun-license terms", href: "/glossary" },
      ]}
    />
  );
}
