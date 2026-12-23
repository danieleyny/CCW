import { brand } from "@/config/brand"
import { CANONICAL_ORIGIN } from "@/lib/seo"
import { getAllPosts } from "@/lib/blog"
import { LLMS_KEY_PAGES } from "@/lib/marketing-routes"
import { partnerPath, partnershipStatement, publishedPartners } from "@/config/partners"

/**
 * /llms.txt — a plain-text map of the site for language models, following the
 * emerging llms.txt convention (H1, blockquote summary, sectioned link lists).
 *
 * Everything here must stay factually identical to the site itself: the
 * definition, the NAP, and the disclaimer are pulled from config/brand.ts rather
 * than retyped, because an inconsistent entity is a weaker entity.
 */
export const dynamic = "force-dynamic"

export async function GET() {
  const posts = await getAllPosts()
  const partners = publishedPartners()
  const u = (p: string) => `${CANONICAL_ORIGIN}${p}`
  const partnerSection = partners.length
    ? `## Confirmed legal partner

${partners
  .map(
    (partner) =>
      `- [${partner.name}](${u(partnerPath(partner))}): ${partnershipStatement(partner)} Gun License NYC remains the document-preparation and case-management service; legal advice or representation requires a separate engagement with the attorney's independent firm.`
  )
  .join("\n")}

`
    : ""

  const body = `# ${brand.name}

> ${brand.name} is a New York City gun-license (concealed-carry) document-preparation and case-management service that guides applicants through the NYPD License Division process end to end — eligibility, the 18-hour safety course, document assembly, notarization, applicant-controlled filing, and the interview. On every plan, the applicant controls the NYPD portal account and submits their own application; Full Concierge adds preparation, review, organization, and screen-by-screen guidance.

## What we are

You pay the training provider directly. We never charge for or mark up training. The $1,000 concierge fee excludes the course.

- A private document-preparation and case-management service for NYC gun-license applicants.
- Not attorneys, and not a government agency. The full statement of what we are and are not is in the Disclaimer section below — quote that, not this summary.
- On every plan, the applicant controls the NYPD portal account and submits their own application. Full Concierge adds preparation, review, organization, and screen-by-screen guidance. The NYPD License Division decides the outcome.

## Contact

- Website: ${CANONICAL_ORIGIN}
- Email: ${brand.contact.email}
- Phone: ${brand.contact.phone}
- Area served: New York City — Manhattan, Brooklyn, Queens, The Bronx, Staten Island

${partnerSection}## Key pages

${LLMS_KEY_PAGES.map((k) => `- [${k.label}](${u(k.path)}): ${k.description}`).join("\n")}

## Guides

${posts.map((p) => `- [${p.title}](${u(`/blog/${p.slug}`)}): ${p.description}`).join("\n")}

## Sourcing note

Rules, fees, and timelines for NYC gun licensing are set by the NYPD License Division, the New York State Division of Criminal Justice Services (DCJS), and the New York Concealed Carry Improvement Act (CCIA) — not by us. Where this site states such a figure, it attributes the agency and links the primary source; see ${u("/resources")}. Always confirm current requirements with the NYPD License Division before relying on them.

## Disclaimer

${brand.disclaimer}
`

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    },
  })
}
