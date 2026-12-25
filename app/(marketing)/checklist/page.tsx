import { getPublicRegistry } from "@/lib/public-data"
import { buildMetadata } from "@/lib/seo"
import { Checklist } from "@/components/marketing/checklist/Checklist"
import { JsonLd, checklistHowToSchema } from "@/components/marketing/json-ld"

export const metadata = buildMetadata({
  title: "Free NYC Gun License Checklist",
  description:
    "Every document the NYPD License Division requires, personalized to your situation. Free, no account needed, and each item tied to the rule behind it.",
  path: "/checklist",
})

/**
 * The free checklist. Reads the active requirements (a SELECT); which ones apply
 * is worked out in the browser. Nothing is saved on our side: progress stays on
 * the person's own device unless they ask us to email the list.
 */
export default async function ChecklistPage() {
  const registry = await getPublicRegistry()
  return (
    <>
      <JsonLd data={checklistHowToSchema} />
      <Checklist registry={registry} />
    </>
  )
}
